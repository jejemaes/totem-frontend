<script setup lang="ts">
/*
 * A company's name, typed or picked from the CBE register: as the user types,
 * the register's matches drop down (name, city, VAT), and a pick fills in the
 * rest of the form -- VAT number, address, country.
 *
 * NOT a <Field> widget, and NOT detached either: it injects the form context
 * itself, the one component besides fields/Field.vue to do so. A registry
 * widget emits its own value and nothing else, and filling the address means
 * writing OTHER keys of the draft. It does so through the context's own `set()`
 * -- the contract is unchanged, no slot or widget learns a new prop. Widening
 * <Form> instead (a `set` in its slot props) was rejected: every form would
 * carry it for one screen.
 *
 * What that buys: every value lives in the draft, so <Form> keeps doing what a
 * detached widget would have to re-implement -- dirty tracking, re-seeding on a
 * new record, the 422 on `name`, readonly. It registers ONE key, `name`, the
 * way Field.vue does; the keys a pick writes are registered by their own
 * <Field>s.
 *
 * A pick writes only what the register knows (contactCompanyLookup.ts): an
 * email typed before it survives. The country goes in as its id, and `select`
 * hands the whole entry to the view, which labels the country field with it.
 */
import AutoComplete, {
  type AutoCompleteCompleteEvent,
  type AutoCompleteOptionSelectEvent,
} from 'primevue/autocomplete'
import Message from 'primevue/message'
import { computed, onScopeDispose, ref, shallowRef, useId, watchEffect } from 'vue'

import { useFormContext } from '@/components/form/context'
import FieldWrapper from '@/components/form/fields/FieldWrapper.vue'
import type { FieldOptions, FieldValue } from '@/components/form/fields/types'
import { lookupCompaniesByName, type CompanyLookup } from '@/resources/contacts'

import {
  COMPANY_LOOKUP_MIN_LENGTH,
  canLookup,
  companyPrefill,
  companySubtitle,
  lookupErrorMessage,
} from './contactCompanyLookup'

const props = withDefaults(
  defineProps<{
    /** The draft key holding the name. */
    name?: string
    label?: string
    help?: string
    required?: boolean
    /** `maxLength` and `placeholder`, read as CharField reads them. */
    options?: FieldOptions
  }>(),
  { name: 'name', label: undefined, help: undefined, required: false, options: undefined },
)

const emit = defineEmits<{
  /** After the pick is written into the draft. */
  select: [company: CompanyLookup]
}>()

const form = useFormContext()

// The same three steps as Field.vue, for the same reasons: synchronous, so the
// key is in the draft before the first paint; `required` may be reactive; an
// unmount (`v-if`) drops the constraint and keeps the value.
form.register(props.name, null)
watchEffect(() => form.setRequired(props.name, props.required))
onScopeDispose(() => form.unregister(props.name))

const inputId = useId()

const text = computed(() => {
  const value = form.values[props.name]
  return typeof value === 'string' ? value : ''
})

const suggestions = shallowRef<CompanyLookup[]>([])
const searching = ref(false)
/** The register's refusal, under the field. The input stays usable: the name
    can always be typed by hand. */
const lookupError = ref<string | null>(null)

/**
 * The input's model. A typed character is a string; a pick hands over the
 * entry itself, which `onPick` writes -- name included -- so it is ignored here.
 */
function onInput(next: unknown): void {
  if (typeof next !== 'string') return
  const value: FieldValue = next === '' ? null : next
  form.set(props.name, value)
}

// The race-ticket idiom (useResourceList, UserRolesSelectionWidget): a slower
// answer to an older term must not replace the list of the current one.
let seq = 0
let inFlight: AbortController | undefined

async function onComplete(event: AutoCompleteCompleteEvent): Promise<void> {
  const ticket = ++seq
  inFlight?.abort()
  // AutoComplete already waits for `min-length`; spaces do not count here,
  // and a shorter term is a 422.
  if (!canLookup(event.query)) {
    suggestions.value = []
    return
  }
  const controller = (inFlight = new AbortController())
  searching.value = true
  lookupError.value = null
  try {
    const found = await lookupCompaniesByName(event.query.trim(), controller.signal)
    if (ticket !== seq) return
    suggestions.value = found
  } catch (caught) {
    if (ticket !== seq || controller.signal.aborted) return
    suggestions.value = []
    lookupError.value = lookupErrorMessage(caught)
  } finally {
    if (ticket === seq) searching.value = false
  }
}

onScopeDispose(() => inFlight?.abort())

function onPick(event: AutoCompleteOptionSelectEvent): void {
  const company = event.value as CompanyLookup
  for (const [key, value] of Object.entries(companyPrefill(company))) form.set(key, value)
  emit('select', company)
}

function optionName(company: CompanyLookup): string {
  return company.name ?? company.display_name ?? ''
}

/** AutoComplete renders its own InputText: `maxlength` reaches it through pt. */
const inputPt = computed(() => ({
  pcInputText: { root: { maxlength: props.options?.maxLength } },
}))
</script>

<template>
  <FieldWrapper
    :input-id="inputId"
    :label="label"
    :help="help"
    :required="required"
    :error="form.error(name)"
  >
    <AutoComplete
      :input-id="inputId"
      fluid
      :model-value="text"
      :suggestions="suggestions"
      :option-label="optionName"
      :min-length="COMPANY_LOOKUP_MIN_LENGTH"
      :delay="300"
      :loading="searching"
      empty-search-message="No company of that name in the register."
      :disabled="form.readonly.value"
      :invalid="form.invalid(name)"
      :placeholder="options?.placeholder"
      :pt="inputPt"
      @update:model-value="onInput"
      @complete="onComplete"
      @option-select="onPick"
    >
      <template #option="{ option }">
        <div class="lookup__option">
          <span class="lookup__name">{{ optionName(option) }}</span>
          <small v-if="companySubtitle(option)" class="lookup__subtitle">
            {{ companySubtitle(option) }}
          </small>
        </div>
      </template>
    </AutoComplete>

    <Message v-if="lookupError" severity="warn" size="small" variant="simple">
      {{ lookupError }}
    </Message>
  </FieldWrapper>
</template>

<style scoped>
.lookup__option {
  display: grid;
}

.lookup__name {
  font-weight: 600;
}

.lookup__subtitle {
  color: var(--app-muted);
}
</style>
