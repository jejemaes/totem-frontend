<script setup lang="ts">
/*
 * /accounting/expenses: the page chrome around ExpenseListView, and the ONE
 * place that knows what opening a row means here: a route push. The view
 * itself has no router. The filter bar and the selection bar are
 * RecordBrowser's, over EXPENSE_SOURCE -- one view for now, a card view can
 * join it as a second slot.
 *
 * Beside "New", "Upload" sends up to twenty scanned invoices and receipts
 * straight to `/upload/` (UploadButton with no form): the OCR reads each one
 * into a draft expense. The list reloads, and a toast counts them, linking
 * to the one's form or to the list narrowed to them (`?id=a,b`) -- a link,
 * not a redirect, so a batch sent while browsing the list does not pull the
 * user away from it.
 */
import Button from 'primevue/button'
import Message from 'primevue/message'
import type { ToastMessageOptions } from 'primevue/toast'
import { computed, ref, useTemplateRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { can } from '@/auth/permissions'
import { uploadedToast } from '@/components/upload/upload'
import UploadButton from '@/components/upload/UploadButton.vue'
import RecordBrowser from '@/containers/RecordBrowser.vue'
import {
  EXPENSE_FILE_ACCEPT,
  EXPENSE_MAX_UPLOAD_BYTES,
  EXPENSE_MAX_UPLOAD_COUNT,
  uploadExpenses,
  type ExpenseDetail,
  type ExpenseUploadPayload,
} from '@/resources/expenses'
import { EXPENSE_SOURCE } from '@/views/accounting/expenseSource'
import ExpenseListView from '@/views/accounting/ExpenseListView.vue'

const route = useRoute()
const router = useRouter()

/** A computed, not a bare `can()` call: `can()` instantiates the store each time. */
const canCreate = computed(() => can('totem.expense.create'))

/** `null` until the first response: no count flashing before it is known. */
const total = ref<number | null>(null)

/** Why the last upload was refused; cleared by the next pick. */
const uploadError = ref<string | null>(null)

const view = useTemplateRef<{ reload(): Promise<void> }>('view')

/** UploadButton's argument order: the files first. */
function upload(files: File[], values: ExpenseUploadPayload): Promise<ExpenseDetail[]> {
  return uploadExpenses(values, files)
}

/**
 * Raised by UploadButton, not by `onUploaded`: it must survive the user
 * leaving this page while the batch is sent.
 */
function uploadToast(expenses: ExpenseDetail[]): ToastMessageOptions {
  return uploadedToast(
    expenses.map((expense) => expense.id),
    { list: 'accounting-expenses', form: 'accounting-expense-edit' },
  )
}

function openRecord(id: string): void {
  // route.query carried along, so Back from the form lands on the same page,
  // sort and filters.
  void router.push({ name: 'accounting-expense-edit', params: { id }, query: route.query })
}
</script>

<template>
  <section class="page">
    <header class="page__header">
      <div>
        <h1>Expenses</h1>
        <p class="page__subtitle">
          <template v-if="total !== null">{{ total }} expense{{ total > 1 ? 's' : '' }}</template>
        </p>
      </div>

      <div v-if="canCreate" class="expenses__actions">
        <UploadButton
          multiple
          outlined
          :upload="upload"
          :toast="uploadToast"
          :accept="EXPENSE_FILE_ACCEPT"
          :max-bytes="EXPENSE_MAX_UPLOAD_BYTES"
          :max-count="EXPENSE_MAX_UPLOAD_COUNT"
          @uploaded="view?.reload()"
          @failed="uploadError = $event"
        />
        <RouterLink :to="{ name: 'accounting-expense-create', query: route.query }">
          <Button label="New" icon="pi pi-plus" />
        </RouterLink>
      </div>
    </header>

    <Message v-if="uploadError" severity="error" closable @close="uploadError = null">
      {{ uploadError }}
    </Message>

    <RecordBrowser
      ref="view"
      :source="EXPENSE_SOURCE"
      view-type="list"
      sync-url
      search-placeholder="Search a number, a name or a reference…"
    >
      <template #list>
        <ExpenseListView @open="openRecord" @loaded="total = $event" />
      </template>
    </RecordBrowser>
  </section>
</template>

<style scoped>
.expenses__actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
</style>
