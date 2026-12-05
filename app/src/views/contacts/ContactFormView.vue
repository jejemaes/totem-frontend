<script setup lang="ts">
import { storeToRefs } from 'pinia'
import Dialog from 'primevue/dialog'
import Tab from 'primevue/tab'
import TabList from 'primevue/tablist'
import TabPanel from 'primevue/tabpanel'
import TabPanels from 'primevue/tabpanels'
import Tabs from 'primevue/tabs'
import { computed, ref, useTemplateRef, watch } from 'vue'

import { useSystemStore } from '@/auth/systemStore'
import type { FormData } from '@/components/form/context'
import FieldGroup from '@/components/form/FieldGroup.vue'
import Field from '@/components/form/fields/Field.vue'
import type { FieldValue } from '@/components/form/fields/types'
import FormColumns from '@/components/form/FormColumns.vue'
import FormView from '@/components/form/FormView.vue'
import ContactCompanyLookupName from '@/components/form/widget/ContactCompanyLookupName.vue'
import { useResourceForm } from '@/composables/useResourceForm'
import { searchContactTags } from '@/resources/contactTags'
import { searchCountries, type CountryRef } from '@/resources/countries'
import {
  createContact,
  displayContact,
  fetchContact,
  fetchContactDefaults,
  searchCompanies,
  updateContact,
  type CompanyLookup,
  type ContactCreatePayload,
  type ContactDetail,
  type ContactRef,
  type ContactTagRef,
  type ContactUpdatePayload,
} from '@/resources/contacts'

import CompanyContactListView from './CompanyContactListView.vue'
import ContactBankAccountListView from './ContactBankAccountListView.vue'

/*
 * The contact form, for both creating and editing, and with NO router: the record
 * comes in as the `id` prop and every way out is an event -- the routed page
 * turns those into navigation, a Dialog into closing itself.
 * `useResourceForm` owns everything that differs -- loading the record, POST
 * versus PATCH, the error mapping -- and <FormView> everything drawn around the
 * fields, so what is left here is the field list and the payloads.
 *
 * Simpler than UserFormView: every value lives in the <Form> draft and there is
 * no detached widget to seed or to diff. Even the company name's register
 * lookup writes into the draft: <ContactCompanyLookupName> fills the address
 * through the form context, so a pick is an ordinary, dirty edit. The relations are ordinary fields --
 * the country and the parent company hold the id of their row, the tags hold a
 * list of ids, and <Form> diffs the list for us.
 *
 * A contact is a person or a company, and `is_company` -- the switch at the
 * top -- decides which side's fields are shown. The other side's fields are
 * unmounted, not cleared: their values stay in the draft, so switching back and
 * forth loses nothing, and an unmounted <Field> drops its `required`. What
 * reaches the backend is decided by the payloads below, not by what is mounted.
 *
 * A stored contact ends with tabs: "Contacts", a company's persons
 * (CompanyContactListView), and "Bank accounts" (ContactBankAccountListView).
 * Both are nested resources with their own writes, so the tabs hold no
 * <Field>: editing an account never makes the contact dirty. Adding or editing
 * a person opens THIS view again in a Dialog -- a self-reference,
 * `mode="dialog"`, with `company` set so a new person starts attached to it.
 */
const props = withDefaults(
  defineProps<{
    /** `null` creates. A prop rather than the route param, so a modal can drive it. */
    id: string | null
    /** 'dialog' inside a Dialog: no card, no leave guard, no record pager. */
    mode?: 'page' | 'dialog'
    /**
     * The company a NEW contact is created in: it starts as a person whose
     * `parent` is this one, and the Type switch is hidden. Ignored on an edit,
     * which shows what is stored. Off by default.
     */
    company?: ContactRef | null
  }>(),
  { mode: 'page', company: null },
)

const emit = defineEmits<{
  saved: [contact: ContactDetail, mode: 'create' | 'edit']
  /** Cancel, or "Back" after a failed load: the caller decides where that goes. */
  cancel: []
  /** The heading for whoever frames this form -- a page's <h1>, a Dialog's header. */
  title: [title: string]
}>()

/** `FieldValue` is wider than the payload accepts: these fields only ever
    produce strings, but the type does not say so. */
function text(value: FieldValue): string | null {
  return typeof value === 'string' ? value : null
}

/**
 * The same narrowing for the one list-valued field.
 *
 * The tag ids are ULIDs, so anything that is not a non-empty string is dropped
 * rather than sent -- the payload types them `string[]`.
 */
function ids(value: FieldValue): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((id): id is string => typeof id === 'string' && id !== '')
}

/*
 * Each side's own fields, mirroring `ContactService.PERSON_FIELDS` and
 * `COMPANY_FIELDS` in the backend: a company must hold NULL in every person
 * field and the other way round, or the save is a 422 naming the field.
 */
const PERSON_FIELDS = ['last_name', 'first_name', 'birth_date', 'parent'] as const
const COMPANY_FIELDS = ['name', 'vat'] as const

/*
 * Both payloads are built key by key, never by copying the draft.
 *
 * The relations go out as ids -- `country` as the bare ISO code, `parent` as a
 * contact id, `tags` as the list of tag ids -- which is what the draft holds. A relation is written as
 * the id of its target, never as the nested object the GET returns.
 *
 * What is NOT sent still matters: the backend deserialises with
 * `exclude_unset=True`, so an omitted `tags` LEAVES THE RELATION ALONE while an
 * explicit `[]` clears it. updatePayload below therefore mentions the key only
 * when <Form> reports it as edited -- editing a phone number must not touch the
 * tags.
 */
function createPayload(values: FormData): ContactCreatePayload {
  // Only the shown side's fields: the hidden ones may still hold what was typed
  // before the switch was flipped, and the backend refuses them.
  const side: ContactCreatePayload =
    values.is_company === true
      ? { name: text(values.name), vat: text(values.vat) }
      : {
          last_name: text(values.last_name),
          first_name: text(values.first_name),
          birth_date: text(values.birth_date),
          parent: text(values.parent),
        }
  return {
    is_company: values.is_company === true,
    ...side,
    email: text(values.email),
    mobile: text(values.mobile),
    number: text(values.number),
    street: text(values.street),
    zip: text(values.zip),
    city: text(values.city),
    country: text(values.country),
    tags: ids(values.tags),
  }
}

/**
 * Only the keys <Form> reports as edited reach the PATCH: an untouched field
 * must not be echoed back, and an empty body would be a no-op the backend
 * reports as a 404.
 *
 * The type, on the other hand, may force keys that were NOT edited. The backend
 * reads every absent key from the stored record, so a person turned into a
 * company still has its stored last name -- and is refused -- unless the PATCH
 * nulls it. Changing `is_company` therefore sends `null` for every field of the
 * side being left. And an edit made on the hidden side (typed, then switched
 * back) is dropped, for the same refusal.
 */
function updatePayload(changed: FormData): ContactUpdatePayload {
  const body: ContactUpdatePayload = {}
  // The type the record is saved as: the edited one, or the stored one.
  const isCompany =
    'is_company' in changed ? changed.is_company === true : form.record.value?.is_company === true
  if ('is_company' in changed) {
    body.is_company = isCompany
    for (const key of isCompany ? PERSON_FIELDS : COMPANY_FIELDS) body[key] = null
  }
  if (isCompany) {
    if ('name' in changed) body.name = text(changed.name)
    if ('vat' in changed) body.vat = text(changed.vat)
  } else {
    if ('last_name' in changed) body.last_name = text(changed.last_name)
    if ('first_name' in changed) body.first_name = text(changed.first_name)
    if ('birth_date' in changed) body.birth_date = text(changed.birth_date)
    if ('parent' in changed) body.parent = text(changed.parent)
  }
  if ('email' in changed) body.email = text(changed.email)
  if ('mobile' in changed) body.mobile = text(changed.mobile)
  if ('number' in changed) body.number = text(changed.number)
  if ('street' in changed) body.street = text(changed.street)
  if ('zip' in changed) body.zip = text(changed.zip)
  if ('city' in changed) body.city = text(changed.city)
  if ('country' in changed) body.country = text(changed.country)
  // The guard is the no-wipe guarantee, not a micro-optimisation: an
  // unconditional `body.tags` would clear the relation on every save that did
  // not touch it.
  if ('tags' in changed) body.tags = ids(changed.tags)
  return body
}

/**
 * The country of the loaded record, nested.
 *
 * `data` below is the DRAFT -- it carries the country's id and nothing else --
 * so the label has to come from the record itself. This is what the many2one
 * field displays when it is read-only, and what labels the current value while
 * the dropdown's own list has not landed yet. Re-seeded through `onLoaded`, the
 * only hook that fires when the route param changes under a reused component.
 */
const country = ref<CountryRef | null>(null)

/** The parent company of the loaded record, nested: the same role as `country`. */
const parent = ref<ContactRef | null>(null)

/**
 * The tags of the loaded record, nested.
 *
 * The same role as `country` above, and it carries more weight: the tags field
 * fetches nothing until its dropdown is opened, so these records are the only
 * thing that can paint the chips on a form the user never opens it on. Without
 * them the field would show bare ULIDs.
 */
const tags = ref<ContactTagRef[]>([])

const form = useResourceForm<ContactDetail>({
  // A getter: the routed page reuses this component when only the param
  // changes, and the prop follows it.
  id: () => props.id,
  defaults: {
    // A person, like the backend's own `default=False`.
    is_company: false,
    name: null,
    vat: null,
    last_name: null,
    first_name: null,
    parent: null,
    email: null,
    mobile: null,
    birth_date: null,
    number: null,
    street: null,
    zip: null,
    city: null,
    country: null,
    tags: [],
  },
  // Both relations are flattened to their ids: the draft carries what a PATCH
  // sends, and the nested objects go to the fields' `record`/`records` options
  // instead. `tags` defaults to `[]` and never to `null` -- that is the empty
  // state every list-valued field holds.
  toForm: (contact) => ({
    // `?? false`: the defaults the backend answers are a PARTIAL record.
    is_company: contact.is_company ?? false,
    name: contact.name,
    vat: contact.vat,
    last_name: contact.last_name,
    first_name: contact.first_name,
    parent: contact.parent?.id ?? null,
    email: contact.email,
    mobile: contact.mobile,
    birth_date: contact.birth_date,
    number: contact.number,
    street: contact.street,
    zip: contact.zip,
    city: contact.city,
    country: contact.country?.id ?? null,
    tags: contact.tags?.map((tag) => tag.id) ?? [],
  }),
  fetchOne: fetchContact,
  // The company overlays the server's defaults rather than the static ones: a
  // server-answered `parent` would otherwise win. And as a nested record, so
  // `onLoaded` hands the many2one its label without a request.
  fetchDefaults: async (signal) => {
    const defaults = await fetchContactDefaults(signal)
    return props.company ? { ...defaults, is_company: false, parent: props.company } : defaults
  },
  onLoaded: (contact) => {
    country.value = contact?.country ?? null
    parent.value = contact?.parent ?? null
    tags.value = contact?.tags ?? []
  },
  create: (values) => createContact(createPayload(values)),
  update: (id, changed) => updateContact(id, updatePayload(changed)),
  notFoundMessage: 'This contact no longer exists.',
  onSaved: (contact, mode) => emit('saved', contact, mode),
})

const { isNew, data, record } = form

const { vatApiSetup } = storeToRefs(useSystemStore())

/**
 * The register lookup on the name: on a new company only, and only where the
 * deployment has a register key. An edit keeps a plain input -- the lookup only
 * serves to prefill, and the backend grants it under the CREATE scope.
 */
const lookupName = computed(() => isNew.value && vatApiSetup.value)

/** The draft got the country's id; its label comes from the entry, so the
    many2one shows the name without a request. */
function onCompanyPicked(company: CompanyLookup): void {
  if (company.country) country.value = company.country
}

/**
 * The persons list, on a company as STORED: flipping the Type switch of an
 * unsaved edit must neither show it nor hide it.
 */
const showMembers = computed(() => !isNew.value && record.value?.is_company === true)

/**
 * The company the persons list is about, as a new person's `parent`. The
 * stored record is untyped (`Record<string, unknown>`), hence the narrowing.
 */
const memberCompany = computed<ContactRef | null>(() => {
  if (!props.id || !record.value) return null
  const label = record.value.display_name
  return {
    id: props.id,
    display_name: typeof label === 'string' ? label : null,
    is_company: true,
  }
})

/**
 * The tabs, on a stored contact in a PAGE only. Not in a Dialog: a person
 * opened from its company's list would stack a bank account Dialog on the
 * contact one -- its accounts are on its own page. And not before the record
 * has landed: `showMembers` is false meanwhile, and the tab strip would jump.
 */
const showTabs = computed(
  () => props.mode === 'page' && !isNew.value && Boolean(props.id) && record.value !== null,
)

/**
 * The open tab: a company opens on its persons, a person on its accounts --
 * the only tab it has. Re-picked when the stored type changes (a save turning
 * a company into a person), or the strip would point at a tab that is gone.
 */
const tab = ref<'contacts' | 'bank-accounts'>('bank-accounts')
watch(
  showMembers,
  (company) => {
    tab.value = company ? 'contacts' : 'bank-accounts'
  },
  { immediate: true },
)

/**
 * The tabs visited. The panels are NOT lazy, so both lists would be mounted --
 * and fetched -- with the form; each is mounted on its first visit instead,
 * then KEPT, so going back and forth does not refetch. See BudgetFormView.
 */
const seenTabs = ref(new Set<string>())
watch(tab, (value) => seenTabs.value.add(value), { immediate: true })

const members = useTemplateRef<{ reload(): Promise<void> }>('members')

/*
 * The Dialog. `memberKey` changes on every open so a FRESH form is mounted
 * each time: reusing the previous one would open "New contact" on the draft of
 * the person edited before.
 */
const memberVisible = ref(false)
const memberKey = ref(0)
const memberId = ref<string | null>(null)
const memberTitle = ref('')

function openMember(id: string | null): void {
  memberId.value = id
  memberKey.value += 1
  memberVisible.value = true
}

function onMemberSaved(): void {
  memberVisible.value = false
  void members.value?.reload()
}

/** The contact's name titles the page once the record has landed: the stored
    one, like the backend's `display_name`, not the draft being typed. */
const title = computed(() => {
  if (isNew.value) return 'New contact'
  if (data.value?.is_company === true) return text(data.value.name ?? null) ?? 'Company'
  const last = text(data.value?.last_name ?? null)
  if (!last) return 'Contact'
  const first = text(data.value?.first_name ?? null)
  return first ? `${first} ${last}` : last
})
</script>

<template>
  <FormView
    :form="form"
    :title="title"
    :mode="mode"
    :skeleton="8"
    @cancel="emit('cancel')"
    @title="emit('title', $event)"
  >
    <template #default="{ draft }">
      <!-- First: it decides which of the fields below are shown. Hidden for a
           person created from its company: it can only be a person. -->
      <Field
        v-if="!(isNew && company)"
        name="is_company"
        widget="boolean_toggle"
        label="Type"
        :options="{ false_label: 'Person', true_label: 'Company' }"
      />

      <!-- Who, beside how to reach them. -->
      <FormColumns>
        <FieldGroup v-if="draft.is_company">
          <!-- The name is what the backend requires of a company. -->
          <ContactCompanyLookupName
            v-if="lookupName"
            label="Name"
            required
            :options="{ maxLength: 255, placeholder: 'Type to search the register…' }"
            @select="onCompanyPicked"
          />

          <Field
            v-else
            name="name"
            widget="string"
            label="Name"
            required
            :options="{ maxLength: 255, placeholder: 'Acme' }"
          />

          <Field
            name="vat"
            widget="string"
            label="VAT number"
            :options="{ maxLength: 32, placeholder: 'BE0123456789' }"
          />
        </FieldGroup>

        <FieldGroup v-else>
          <!-- The last name is what the backend requires of a person. -->
          <Field
            name="last_name"
            widget="string"
            label="Last name"
            required
            :options="{ maxLength: 255, placeholder: 'Doe' }"
          />

          <Field
            name="first_name"
            widget="string"
            label="First name"
            :options="{ maxLength: 255, placeholder: 'Jane' }"
          />

          <!-- Companies only: the backend refuses a person as a parent. -->
          <Field
            name="parent"
            widget="many2one"
            label="Company"
            :options="{
              fetch: searchCompanies,
              record: parent,
              relationDisplay: displayContact,
              permission: 'totem.contact.read',
            }"
          />
        </FieldGroup>

        <FieldGroup>
          <Field
            name="email"
            widget="string"
            label="Email"
            :options="{ maxLength: 255, placeholder: 'jane.doe@example.com' }"
          />

          <Field name="mobile" widget="string" label="Mobile" :options="{ maxLength: 32 }" />
        </FieldGroup>
      </FormColumns>

      <!-- One titled group, its fields read row by row: number | street,
           zip | city, then the country. -->
      <FieldGroup title="Address">
        <FormColumns>
          <Field
            name="number"
            widget="string"
            label="Number"
            :options="{ maxLength: 32, placeholder: '12A' }"
            help="Street number, not necessarily numeric (12A, 3 bis, …)."
          />

          <Field name="street" widget="string" label="Street" :options="{ maxLength: 255 }" />

          <Field name="zip" widget="string" label="Zip" :options="{ maxLength: 32 }" />

          <Field name="city" widget="string" label="City" :options="{ maxLength: 255 }" />

          <!-- A relation: the draft holds the ISO code, the dropdown is filled
               by the countries endpoint and its filter box searches there.
               `record` is what the field shows when it is read-only -- the
               nested country the GET already returned, so that mode costs no
               request. -->
          <Field
            name="country"
            widget="many2one"
            label="Country"
            :options="{
              fetch: searchCountries,
              record: country,
              permission: 'totem.country.read',
            }"
          />
        </FormColumns>
      </FieldGroup>

      <FormColumns>
        <!-- Stored as a calendar day: no time, no timezone. Persons only. -->
        <Field v-if="!draft.is_company" name="birth_date" widget="date" label="Birth date" />

        <!-- The only list-valued field of the form: the draft holds the tag ids, the chips are painted from the
             tags the GET already nested, and /contact-tags/ is not called
             until the dropdown is opened. -->
        <Field
          name="tags"
          widget="many2many_tags"
          label="Tags"
          :options="{
            fetch: searchContactTags,
            records: tags,
            permission: 'totem.contacttag.read',
            placeholder: 'Add a tag…',
          }"
        />
      </FormColumns>

      <!-- The lists are keyed on the id: the routed page reuses this component
           when only the param changes, and they must follow. -->
      <Tabs v-if="showTabs && id" v-model:value="tab" class="contact-form__tabs">
        <TabList>
          <Tab v-if="showMembers" value="contacts">Contacts</Tab>
          <Tab value="bank-accounts">Bank accounts</Tab>
        </TabList>
        <TabPanels>
          <TabPanel v-if="showMembers" value="contacts">
            <CompanyContactListView
              v-if="seenTabs.has('contacts')"
              ref="members"
              :key="id"
              :company-id="id"
              @open="openMember"
            />
          </TabPanel>

          <TabPanel value="bank-accounts">
            <ContactBankAccountListView
              v-if="seenTabs.has('bank-accounts')"
              :key="id"
              :contact-id="id"
            />
          </TabPanel>
        </TabPanels>
      </Tabs>

      <!-- Teleported to <body>: the form inside is not nested in this one. -->
      <Dialog
        v-if="showMembers"
        v-model:visible="memberVisible"
        modal
        :header="memberTitle"
        :style="{ width: '48rem' }"
      >
        <ContactFormView
          :key="memberKey"
          :id="memberId"
          mode="dialog"
          :company="memberCompany"
          @saved="onMemberSaved"
          @cancel="memberVisible = false"
          @title="memberTitle = $event"
        />
      </Dialog>
    </template>
  </FormView>
</template>

<style scoped>
/* The panel's own padding sits flush with the fields above. */
.contact-form__tabs :deep(.p-tabpanels) {
  padding: 1rem 0 0;
}
</style>
