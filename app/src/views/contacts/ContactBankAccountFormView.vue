<script setup lang="ts">
import { computed } from 'vue'

import type { FormData } from '@/components/form/context'
import Field from '@/components/form/fields/Field.vue'
import type { FieldValue } from '@/components/form/fields/types'
import FormColumns from '@/components/form/FormColumns.vue'
import FormView from '@/components/form/FormView.vue'
import { useResourceForm } from '@/composables/useResourceForm'
import { formatIban } from '@/resources/bankIdentifiers'
import {
  createContactBankAccount,
  deleteContactBankAccount,
  fetchContactBankAccount,
  fetchContactBankAccountDefaults,
  updateContactBankAccount,
  type ContactBankAccountCreatePayload,
  type ContactBankAccountDetail,
  type ContactBankAccountUpdatePayload,
} from '@/resources/contactBankAccounts'

/*
 * The bank account form, for both adding and editing, built to sit in a Dialog
 * (`mode="dialog"`, no router), like BudgetLineFormView.
 *
 * The contact is a PROP, not a field: an account is added from inside its
 * contact, and the backend takes the holder from the path, never from the body.
 *
 * `sequence` is not a field either: the list's drag handle is how an account is
 * ranked, and a number typed here would only collide with the ones the
 * resequence route writes. The IBAN and the BIC go out as typed -- spaces
 * included -- since the backend compacts them before validating.
 */
const props = defineProps<{
  /** `null` adds. */
  id: string | null
  contactId: string
}>()

const emit = defineEmits<{
  saved: [account: ContactBankAccountDetail, mode: 'create' | 'edit']
  cancel: []
  deleted: []
  /** The heading for whoever frames this form -- here, the Dialog's header. */
  title: [title: string]
}>()

/** `FieldValue` is wider than the payload accepts; blank is `null`. */
function text(value: FieldValue): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null
}

function createPayload(values: FormData): ContactBankAccountCreatePayload {
  return {
    // `required` keeps an empty IBAN from reaching here.
    iban: text(values.iban) ?? '',
    bic: text(values.bic),
  }
}

/** Only the keys <Form> reports as edited reach the PATCH. */
function updatePayload(changed: FormData): ContactBankAccountUpdatePayload {
  const body: ContactBankAccountUpdatePayload = {}
  if ('iban' in changed) body.iban = text(changed.iban) ?? ''
  if ('bic' in changed) body.bic = text(changed.bic)
  return body
}

const form = useResourceForm<ContactBankAccountDetail>({
  id: () => props.id,
  defaults: { iban: null, bic: null },
  toForm: (account) => ({ iban: account.iban, bic: account.bic }),
  fetchOne: (id, signal) => fetchContactBankAccount(props.contactId, id, signal),
  fetchDefaults: (signal) => fetchContactBankAccountDefaults(props.contactId, signal),
  create: (values) => createContactBankAccount(props.contactId, createPayload(values)),
  update: (id, changed) =>
    updateContactBankAccount(props.contactId, id, updatePayload(changed)),
  notFoundMessage: 'This bank account no longer exists.',
  onSaved: (account, mode) => emit('saved', account, mode),
  remove: (id) => deleteContactBankAccount(props.contactId, id),
  onDeleted: () => emit('deleted'),
  deleteErrorMessage: 'This bank account could not be deleted.',
})

const { isNew, data } = form

/** The stored IBAN, printed by groups of four, titles an edit. */
const title = computed(() =>
  isNew.value ? 'New bank account' : (formatIban(data.value?.iban ?? null) ?? 'Bank account'),
)
</script>

<template>
  <!-- Every write is under the contact's UPDATE scope, delete included. -->
  <FormView
    :form="form"
    :title="title"
    mode="dialog"
    :skeleton="2"
    create-label="Add"
    delete-permission="totem.contact.update"
    delete-header="Delete this bank account?"
    :delete-message="`“${title}” will be removed from the contact.`"
    @cancel="emit('cancel')"
    @title="emit('title', $event)"
  >
    <FormColumns>
      <!-- 42 rather than the stored 34: typed with its spaces, an IBAN is
           longer, and the backend compacts it before checking. -->
      <Field
        name="iban"
        widget="string"
        label="IBAN"
        required
        :options="{ maxLength: 42, placeholder: 'BE68 5390 0754 7034' }"
      />

      <Field
        name="bic"
        widget="string"
        label="BIC"
        :options="{ maxLength: 14, placeholder: 'GEBABEBB' }"
      />
    </FormColumns>
  </FormView>
</template>
