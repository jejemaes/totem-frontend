<script setup lang="ts">
import Tab from 'primevue/tab'
import TabList from 'primevue/tablist'
import TabPanel from 'primevue/tabpanel'
import TabPanels from 'primevue/tabpanels'
import Tabs from 'primevue/tabs'
import { computed, ref, watch } from 'vue'

import type { FormData } from '@/components/form/context'
import Field from '@/components/form/fields/Field.vue'
import type { RelationFetch } from '@/components/form/fields/many2one'
import type { FieldValue } from '@/components/form/fields/types'
import FieldGroup from '@/components/form/FieldGroup.vue'
import FormColumns from '@/components/form/FormColumns.vue'
import FormView from '@/components/form/FormView.vue'
import { useResourceForm } from '@/composables/useResourceForm'
import { displayAccount, searchAccounts, type AccountRef } from '@/resources/accounts'
import { displayContact, searchContacts, type ContactRef } from '@/resources/contacts'
import { searchAccountBudgets, type BudgetRef } from '@/resources/budgets'
import { searchDocumentFolders, type DocumentFolderRef } from '@/resources/documentFolders'
import {
  fetchProject,
  fetchProjectDefaults,
  generateProject,
  PROJECT_STATUS_CHOICES,
  updateProject,
  type ProjectDetail,
  type ProjectGeneratePayload,
  type ProjectUpdatePayload,
} from '@/resources/projects'
import { displayUser, searchUsers, type UserRef } from '@/resources/users'

/*
 * The project form, for both creating and editing, and with NO router.
 *
 * A create is the backend's `generate`: the project's own fields PLUS what it
 * generates along (`option_account`). The options are chosen ONCE -- the update
 * schema has none -- so their <Field>s only exist on a create, and
 * updatePayload never names them. On a saved project, what was generated is
 * shown instead, read-only: the account, linked from its own side.
 *
 * The status and its dates only exist on a saved project: a project is
 * generated `created`, and neither body takes a date -- the backend stamps
 * them when the status moves. The status is READ-ONLY here: it moves through
 * the Start / Close / Reset actions beside the form (projectSource.ts), one
 * step each, whose answer re-seeds the form. An editable toggle would be a
 * second way to do the same, free to offer a move the backend refuses.
 *
 * `active` has no <Field>: it is written by `toggle-archive/` only, the
 * Archive / Restore actions beside the form (projectSource.ts), which carry it
 * to the account. A checkbox here would PATCH a key the backend ignores.
 *
 * The tabs are NOT `lazy`, for the reason given in BudgetFormView: an
 * unmounted <Field> unregisters from the form.
 */
const props = defineProps<{
  /** `null` creates. A prop rather than the route param, so a modal can drive it. */
  id: string | null
}>()

const emit = defineEmits<{
  saved: [project: ProjectDetail, mode: 'create' | 'edit']
  /** Cancel, or "Back" after a failed load: the caller decides where that goes. */
  cancel: []
  /** The heading for whoever frames this form -- a page's <h1>, a Dialog's header. */
  title: [title: string]
}>()

/** `FieldValue` is wider than the payload accepts. */
function text(value: FieldValue): string | null {
  return typeof value === 'string' && value !== '' ? value : null
}

/**
 * The user and the account of the loaded record, nested: the draft only
 * carries their ids. Re-seeded through `onLoaded`, as in BudgetFormView.
 */
const user = ref<UserRef | null>(null)
const contact = ref<ContactRef | null>(null)
const account = ref<AccountRef | null>(null)
const budget = ref<BudgetRef | null>(null)
const documentFolder = ref<DocumentFolderRef | null>(null)

/**
 * The loader of the read-only budget field, which a many2one needs all the
 * same: the budgets of the project's account, the only one its budget can sit
 * on. Never called while readonly -- the label comes from `budget`.
 */
const searchProjectBudgets: RelationFetch = (name, signal) =>
  searchAccountBudgets(account.value?.id ?? '')(name, signal)

/** Every status, read-only: the row of buttons reads as the workflow. */
const STATUS = { choices: [...PROJECT_STATUS_CHOICES] }

/**
 * Key by key: `generate` FORBIDS unknown keys, so the draft is never copied.
 * The responsible is sent as shown, `null` included: `default-values/` already
 * put the acting user in the field, so an empty one is a choice -- nobody.
 */
function createPayload(values: FormData): ProjectGeneratePayload {
  return {
    code: text(values.code) ?? '',
    name: text(values.name) ?? '',
    user: text(values.user),
    contact: text(values.contact),
    // HtmlField already reports an untouched editor as null, never "<p></p>".
    note: text(values.note),
    option_document: values.option_document === true,
    option_account: values.option_account === true,
    // Never without an account: the backend would refuse it, keyed
    // `option_budget`, for a switch the user may no longer see as on.
    option_budget: values.option_account === true && values.option_budget === true,
  }
}

/** Only the keys <Form> reports as edited reach the PATCH, and never an option. */
function updatePayload(changed: FormData): ProjectUpdatePayload {
  const body: ProjectUpdatePayload = {}
  if ('code' in changed) body.code = text(changed.code) ?? ''
  if ('name' in changed) body.name = text(changed.name) ?? ''
  if ('user' in changed) body.user = text(changed.user)
  if ('contact' in changed) body.contact = text(changed.contact)
  if ('note' in changed) body.note = text(changed.note)
  return body
}

const form = useResourceForm<ProjectDetail>({
  // A getter: the routed page reuses this component when only the param
  // changes, and the prop follows it.
  id: () => props.id,
  // The fallback of `fetchDefaults`, and the only source of `option_account`,
  // which `default-values/` does not announce: it is generate's own.
  defaults: {
    code: null,
    name: null,
    user: null,
    contact: null,
    note: null,
    option_document: false,
    option_account: false,
    option_budget: false,
  },
  toForm: (project) => ({
    code: project.code,
    name: project.name,
    user: project.user?.id ?? null,
    contact: project.contact?.id ?? null,
    status: project.status,
    date_start: project.date_start,
    date_end: project.date_end,
    note: project.note,
    account: project.account?.id ?? null,
    budget: project.budget?.id ?? null,
    document_folder: project.document_folder?.id ?? null,
    create_date: project.create_date,
    update_date: project.update_date,
  }),
  fetchOne: fetchProject,
  // Its `user` is nested, `{ id, login }`: `onLoaded` labels the field from it.
  fetchDefaults: fetchProjectDefaults,
  onLoaded: (project) => {
    user.value = project?.user ?? null
    contact.value = project?.contact ?? null
    account.value = project?.account ?? null
    budget.value = project?.budget ?? null
    documentFolder.value = project?.document_folder ?? null
  },
  create: (values) => generateProject(createPayload(values)),
  update: (id, changed) => updateProject(id, updatePayload(changed)),
  notFoundMessage: 'This project no longer exists.',
  onSaved: (project, mode) => emit('saved', project, mode),
})

const { isNew, data } = form

/**
 * The open tab. Infos only exists on a saved project, so a create opens on
 * Note, and the tab follows a create turning into an edit (the page reuses
 * this component after the redirect) -- as in BudgetFormView.
 */
const tab = ref('note')
watch(isNew, (creating) => {
  if (creating) tab.value = 'note'
})

const title = computed(() =>
  isNew.value ? 'New project' : (text(data.value?.name ?? null) ?? 'Project'),
)
</script>

<template>
  <FormView
    :form="form"
    :title="title"
    :skeleton="4"
    @cancel="emit('cancel')"
    @title="emit('title', $event)"
  >
    <template #default="{ draft }">
      <!-- Moved by the actions beside the form, never by a save. -->
      <Field
        v-if="!isNew"
        name="status"
        widget="selection_toggle"
        label="Status"
        readonly
        :options="STATUS"
      />

      <FormColumns>
        <Field
          name="code"
          widget="string"
          label="Code"
          required
          :options="{ maxLength: 50, placeholder: 'WEB-2027' }"
          help="Upper case letters, digits, '_' and '-' only. Also the code of its account."
        />

        <Field
          name="name"
          widget="string"
          label="Name"
          required
          :options="{ maxLength: 255, placeholder: 'New website' }"
        />
      </FormColumns>

      <!-- Read down each column: what the project generates on the left, one
           under the other -- the options on a create, what they generated on an
           edit --, the responsible, the contact and the dates on the right. -->
      <FormColumns>
        <FieldGroup>
          <!-- Chosen once: an option on a create, what it generated on an edit.
               In the backend's order: documents, account, budget. -->
          <Field
            v-if="isNew"
            name="option_document"
            widget="boolean_toggle"
            label="Generate a folder"
            help="A folder at the top of the documents, for the project's files. Cannot be added later."
          />
          <Field
            v-else
            name="document_folder"
            widget="many2one"
            label="Folder"
            readonly
            :options="{
              fetch: searchDocumentFolders,
              record: documentFolder,
              permission: 'totem.documentfolder.read',
            }"
            help="Generated with the project, it follows its name."
          />

          <Field
            v-if="isNew"
            name="option_account"
            widget="boolean_toggle"
            label="Generate an account"
            help="Tracks the revenues and expenses of the project. Cannot be added later."
          />
          <Field
            v-else
            name="account"
            widget="many2one"
            label="Account"
            readonly
            :options="{
              fetch: searchAccounts,
              record: account,
              relationDisplay: displayAccount,
              permission: 'totem.account.read',
            }"
            help="Generated with the project, it follows its code, name and archiving."
          />

          <!-- A budget sits on the project's account: offered only once the
               account is asked for. Hidden, its <Field> unregisters and leaves
               `values`; createPayload checks the account all the same. -->
          <Field
            v-if="isNew && draft.option_account === true"
            name="option_budget"
            widget="boolean_toggle"
            label="Generate a budget"
            help="Plans the revenues and expenses of the project, on its account. Cannot be added later."
          />
          <Field
            v-else-if="!isNew"
            name="budget"
            widget="many2one"
            label="Budget"
            readonly
            :options="{
              fetch: searchProjectBudgets,
              record: budget,
              permission: 'totem.budget.read',
            }"
            help="Generated with the project, it follows its name, responsible and archiving."
          />
        </FieldGroup>

        <FieldGroup>
          <Field
            name="user"
            widget="many2one"
            label="Responsible"
            :options="{
              fetch: searchUsers,
              record: user,
              relationDisplay: displayUser,
              permission: 'totem.user.read',
            }"
            help="The user in charge of the project."
          />

          <Field
            name="contact"
            widget="many2one"
            label="Contact"
            :options="{
              fetch: searchContacts,
              record: contact,
              relationDisplay: displayContact,
              permission: 'totem.contact.read',
            }"
            help="The person or company the project is for."
          />

          <!-- Stamped by the backend, never sent. -->
          <template v-if="!isNew">
            <Field name="date_start" widget="datetime" label="Started on" readonly />

            <Field name="date_end" widget="datetime" label="Finished on" readonly />
          </template>
        </FieldGroup>
      </FormColumns>

      <Tabs v-model:value="tab" class="project-form__tabs">
        <TabList>
          <Tab value="note">Note</Tab>
          <Tab v-if="!isNew" value="infos">Infos</Tab>
        </TabList>
        <TabPanels>
          <TabPanel value="note">
            <!-- Default options: `allowWidget` stays off, like the
                 backend's HtmlField on this model. -->
            <Field name="note" widget="html" label="Note" :options="{ rows: 8 }" />
          </TabPanel>

          <!-- Shown, never sent: neither schema accepts the dates. -->
          <TabPanel v-if="!isNew" value="infos">
            <FormColumns>
              <Field name="create_date" widget="datetime" label="Created on" readonly />
              <Field name="update_date" widget="datetime" label="Last updated" readonly />
            </FormColumns>
          </TabPanel>
        </TabPanels>
      </Tabs>
    </template>
  </FormView>
</template>

<style scoped>
/* The panel's own padding sits flush with the fields above. */
.project-form__tabs :deep(.p-tabpanels) {
  padding: 1rem 0 0;
}
</style>
