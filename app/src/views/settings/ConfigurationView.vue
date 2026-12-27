<script setup lang="ts">
import Fieldset from 'primevue/fieldset'
import { computed } from 'vue'

import { can } from '@/auth/permissions'
import { useSystemStore } from '@/auth/systemStore'
import type { FormData } from '@/components/form/context'
import Field from '@/components/form/fields/Field.vue'
import type { FieldValue } from '@/components/form/fields/types'
import FormView from '@/components/form/FormView.vue'
import { useResourceForm, type ResourceForm } from '@/composables/useResourceForm'
import {
  fetchConfiguration,
  updateConfiguration,
  type Configuration,
  type ConfigurationUpdatePayload,
} from '@/resources/configuration'
import { countryDisplayNames, searchCountries } from '@/resources/countries'
import { CURRENCY_CODE_CHOICES, currencyOf } from '@/resources/currencies'

/*
 * The deployment's configuration parameters, with NO router: every way out is
 * an event, so the routed page decides what to frame it with.
 *
 * A SINGLETON form, shaped like ProfileView: the endpoint has no id, so `id` is
 * a constant and `isNew` is always false, there is no Cancel (nowhere to go
 * back to) and no Delete. A save stays here: the composable re-seeds the form
 * from the PATCH response.
 *
 * The parameters are grouped by the module reading them, one <Fieldset> each --
 * the wire prefix (`account_ocr_`, `contact_`) is that same grouping. A
 * <Fieldset> is purely visual: <Field> reaches <Form> through inject, across
 * any wrapper, so the groups register nothing.
 */
const emit = defineEmits<{
  saved: [configuration: Configuration]
  /** The heading for whoever frames this form -- a page's <h1>, a Dialog's header. */
  title: [title: string]
}>()

/** useResourceForm needs an id; the URL has none, not even an alias. */
const SINGLETON = 'configuration'

/**
 * Read is what the route requires; update is what the actions row needs.
 *
 * Without the update scope the form is rendered READ-ONLY rather than hidden,
 * like the website configuration -- which is what lets the menu entry carry the
 * single `totem.configuration.read` gate and stay honest.
 *
 * Note that the read scope alone shows the Veryfi secrets, masked but
 * revealable: the backend answers them to that scope, so masking them harder
 * here would protect nothing.
 */
const canUpdate = computed(() => can('totem.configuration.update'))

/** `FieldValue` is wider than the payload accepts: these fields only ever
    produce strings, but the type does not say so. */
function text(value: FieldValue): string | null {
  return typeof value === 'string' ? value : null
}

function toForm(configuration: Configuration): FormData {
  return {
    account_ocr_veryfi_client_id: configuration.account_ocr_veryfi_client_id,
    account_ocr_veryfi_client_secret: configuration.account_ocr_veryfi_client_secret,
    account_ocr_veryfi_api_key: configuration.account_ocr_veryfi_api_key,
    base_default_currency: configuration.base_default_currency,
    contact_default_country: configuration.contact_default_country,
  }
}

/**
 * Only the keys <Form> reports as edited reach the PATCH: the backend writes
 * what it is sent, so echoing an untouched secret back is not a no-op -- and
 * an explicit `null` clears the parameter.
 */
function updatePayload(changed: FormData): ConfigurationUpdatePayload {
  const body: ConfigurationUpdatePayload = {}
  if ('account_ocr_veryfi_client_id' in changed) {
    body.account_ocr_veryfi_client_id = text(changed.account_ocr_veryfi_client_id)
  }
  if ('account_ocr_veryfi_client_secret' in changed) {
    body.account_ocr_veryfi_client_secret = text(changed.account_ocr_veryfi_client_secret)
  }
  if ('account_ocr_veryfi_api_key' in changed) {
    body.account_ocr_veryfi_api_key = text(changed.account_ocr_veryfi_api_key)
  }
  // Required in the form, and the write schema refuses `null`: a value that
  // is none of our codes is left out rather than sent to fail as a 422.
  const currency = currencyOf(changed.base_default_currency)
  if ('base_default_currency' in changed && currency) {
    body.base_default_currency = currency.code
  }
  if ('contact_default_country' in changed) {
    body.contact_default_country = text(changed.contact_default_country)
  }
  return body
}

const form: ResourceForm = useResourceForm<Configuration>({
  id: () => SINGLETON,
  defaults: {
    account_ocr_veryfi_client_id: null,
    account_ocr_veryfi_client_secret: null,
    account_ocr_veryfi_api_key: null,
    base_default_currency: null,
    contact_default_country: null,
  },
  toForm,
  fetchOne: (_id, signal) => fetchConfiguration(signal),
  // Required by the composable's contract and UNREACHABLE: `id` is a constant,
  // so `save` always takes the update branch.
  create: () => Promise.reject(new Error('The configuration cannot be created.')),
  update: (_id, changed) => updateConfiguration(updatePayload(changed)),
  notFoundMessage: 'The configuration could not be found.',
  onSaved: (configuration) => {
    // The default currency reaches every amount through /system/, loaded once
    // per session: read it again, or the amounts keep the old symbol until the
    // next sign-in.
    void useSystemStore().reload()
    emit('saved', configuration)
  },
})
</script>

<template>
  <FormView
    :form="form"
    title="Configuration"
    :skeleton="5"
    :cancellable="false"
    :readonly="!canUpdate"
    @title="emit('title', $event)"
  >
    <Fieldset legend="General">
      <div class="configuration__fields">
        <Field
          name="base_default_currency"
          widget="selection"
          label="Default currency"
          help="Currency proposed for a new amount, and shown on an amount that names none."
          required
          :options="{ choices: CURRENCY_CODE_CHOICES }"
        />
      </div>
    </Fieldset>

    <Fieldset legend="Contacts">
      <div class="configuration__fields">
        <!-- The parameter holds the bare ISO code, with no nested record to
             label it: `resolve` fetches the one name it needs, and only then. -->
        <Field
          name="contact_default_country"
          widget="many2one"
          label="Default country"
          help="Country proposed for a new contact."
          :options="{
            fetch: searchCountries,
            resolve: countryDisplayNames,
            permission: 'totem.country.read',
          }"
        />
      </div>
    </Fieldset>

    <Fieldset legend="Expense OCR (Veryfi)">
      <div class="configuration__fields">
        <Field
          name="account_ocr_veryfi_client_id"
          widget="string"
          label="Client ID"
          help="Client ID of the Veryfi account reading the uploaded expenses."
          :options="{ maxLength: 255 }"
        />

        <!-- Masked, with an eye to check what was typed. `new-password` and
             not the default `off`, which browsers ignore: they would fill the
             admin's own saved password in here and save it as the secret. -->
        <Field
          name="account_ocr_veryfi_client_secret"
          widget="password"
          label="Client secret"
          help="Client secret of the Veryfi account, signing each request."
          :options="{ maxLength: 255, autocomplete: 'new-password' }"
        />

        <Field
          name="account_ocr_veryfi_api_key"
          widget="password"
          label="API key"
          help="API key of the Veryfi account."
          :options="{ maxLength: 255, autocomplete: 'new-password' }"
        />
      </div>
    </Fieldset>
  </FormView>
</template>

<style scoped>
/* The same rhythm as <Form>'s own `.form__fields`, which a <Fieldset>'s content
   box does not inherit. */
.configuration__fields {
  display: grid;
  gap: 1rem;
}
</style>
