<script setup lang="ts">
/*
 * The bank accounts of ONE contact: the "Bank accounts" tab of the contact
 * form.
 *
 * Deliberately smaller than a list screen, like BudgetLineListView: no filter
 * bar (a contact holds a handful of accounts) and NEVER `syncUrl` -- it sits
 * inside a form, on a page whose query string is not its own. The contact is a
 * prop, and the path of every request.
 *
 * Adding and editing open ContactBankAccountFormView in a Dialog this view owns
 * -- no circular import here, unlike the company's contacts, whose form is the
 * host itself.
 *
 * The rows can be dragged: the rank is what tells the main account from the
 * others, and a drop sends the contact's WHOLE new order to the resequence
 * route. <ListView> does the rest once handed that route -- one page holding
 * every account, in sequence order, no header sort, drops chained.
 */
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import Message from 'primevue/message'
import { computed, ref, useTemplateRef } from 'vue'

import { ApiError } from '@/api/client'
import type { ListQuery, Page } from '@/api/list'
import { can } from '@/auth/permissions'
import DeleteButton from '@/components/list/DeleteButton.vue'
import Field from '@/components/list/Field.vue'
import type { ListRow } from '@/components/list/fields/types'
import ListView from '@/components/list/ListView.vue'
import { formatIban } from '@/resources/bankIdentifiers'
import {
  CONTACT_BANK_ACCOUNT_SORTABLE,
  deleteContactBankAccount,
  listContactBankAccounts,
  resequenceContactBankAccounts,
  type ContactBankAccountFilters,
  type ContactBankAccountRow,
} from '@/resources/contactBankAccounts'

import ContactBankAccountFormView from './ContactBankAccountFormView.vue'

const props = defineProps<{
  /** The contact whose accounts are listed. Fixed for the life of the view. */
  contactId: string
}>()

/**
 * Every write is under the contact's UPDATE scope -- adding, editing, deleting
 * and ranking an account all edit the contact. A computed, not a bare `can()`:
 * see ContactListView.
 */
const canUpdate = computed(() => can('totem.contact.update'))

function fetchPage(
  query: ListQuery<ContactBankAccountFilters>,
  signal: AbortSignal,
): Promise<Page<ContactBankAccountRow>> {
  return listContactBankAccounts(props.contactId, query, signal)
}

/**
 * The resequence route, handed to <ListView> only when a drop can be saved.
 * Decided once -- ListView reads it at creation to size its single page.
 */
const resequence = canUpdate.value
  ? (ids: string[], offset: number): Promise<void> =>
      resequenceContactBankAccounts(props.contactId, ids, offset)
  : undefined

/** A <Field> slot is handed a generic row. */
function account(row: ListRow): ContactBankAccountRow {
  return row as ContactBankAccountRow
}

const list = useTemplateRef<{ reload(): Promise<void> }>('list')

/*
 * The Dialog. `dialogKey` changes on every open so a FRESH form is mounted
 * each time: reusing the previous one would open "New bank account" on the
 * draft of the account edited before.
 */
const dialogVisible = ref(false)
const dialogKey = ref(0)
const editingId = ref<string | null>(null)
const dialogTitle = ref('')

function openForm(id: string | null): void {
  editingId.value = id
  dialogKey.value += 1
  dialogVisible.value = true
}

function onWritten(): void {
  dialogVisible.value = false
  void list.value?.reload()
}

const deleteError = ref<string | null>(null)

async function remove(row: ContactBankAccountRow): Promise<void> {
  deleteError.value = null
  try {
    await deleteContactBankAccount(props.contactId, row.id)
    void list.value?.reload()
  } catch (caught) {
    deleteError.value =
      caught instanceof ApiError ? caught.message : 'This bank account could not be deleted.'
  }
}
</script>

<template>
  <div class="bank-accounts">
    <Message v-if="deleteError" severity="error" :closable="false">{{ deleteError }}</Message>

    <!-- NEVER sync-url: it lives inside a form, on a page whose query string
         is not its own. `iban` is read by the trash's message, outside any
         column once the cog hides it. -->
    <ListView
      ref="list"
      :fetch-page="fetchPage"
      sort-field="sequence"
      :sortable="CONTACT_BANK_ACCOUNT_SORTABLE"
      paginator="compact"
      size="small"
      :resequence="resequence"
      storage-key="contact-bank-accounts"
      :extra-fields="['iban']"
      empty-text="No bank account yet."
    >
      <Field name="iban" label="IBAN">
        <template #default="{ value }">
          <span class="bank-accounts__code">{{ formatIban(value) }}</span>
        </template>
      </Field>

      <Field name="bic" label="BIC" :width="25">
        <template #default="{ value }">
          <span v-if="value" class="bank-accounts__code">{{ value }}</span>
          <span v-else class="muted">—</span>
        </template>
      </Field>

      <template #actions="{ row }">
        <template v-if="canUpdate">
          <Button
            icon="pi pi-pencil"
            text
            rounded
            size="small"
            severity="secondary"
            aria-label="Edit"
            @click="openForm(row.id)"
          />
          <DeleteButton
            label="Delete this bank account?"
            :message="`“${formatIban(account(row).iban)}” will be removed from the contact.`"
            size="small"
            @confirm="remove(account(row))"
          />
        </template>
      </template>
    </ListView>

    <div v-if="canUpdate" class="bank-accounts__footer">
      <Button
        label="Add bank account"
        icon="pi pi-plus"
        size="small"
        text
        @click="openForm(null)"
      />
    </div>

    <Dialog
      v-model:visible="dialogVisible"
      modal
      :header="dialogTitle"
      :style="{ width: '36rem' }"
    >
      <ContactBankAccountFormView
        :key="dialogKey"
        :id="editingId"
        :contact-id="contactId"
        @saved="onWritten"
        @deleted="onWritten"
        @cancel="dialogVisible = false"
        @title="dialogTitle = $event"
      />
    </Dialog>
  </div>
</template>

<style scoped>
.bank-accounts {
  display: grid;
  gap: 0.5rem;
}

.bank-accounts__footer {
  display: flex;
}

.bank-accounts__code {
  font-family: ui-monospace, monospace;
  font-size: 0.85rem;
}
</style>
