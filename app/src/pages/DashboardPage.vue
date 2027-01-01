<script setup lang="ts">
/*
 * /dashboard: a greeting, then the running projects (RunningProjectsView),
 * each with the buttons its options and the user's scopes allow
 * (projectShortcuts.ts). The view draws the cards -- "Planned" and "Actual"
 * emit `budget` and `movements` --; this page fills their two button groups,
 * on the right: the invoices (upload, then the count leading to the expenses
 * of the project's account) and the documents (upload, then the folder).
 * Uploads whose toast names a route, and navigation: a page's to do.
 *
 * Every way out hands the trail back to here (crumbState), so the form or the
 * list reached reads `Dashboard / …` and leads back.
 *
 * An invoice goes straight to `/upload/`, with no form, booked on the
 * project's account: the OCR reads the rest, filled in afterwards from the
 * toast's link. A document opens the documents page's Dialog first
 * (DocumentUploadView: tags, contact, user), then is filed in the project's
 * folder -- the folder being the whole point of starting it from the project.
 */
import Button from 'primevue/button'
import ButtonGroup from 'primevue/buttongroup'
import Message from 'primevue/message'
import type { ToastMessageOptions } from 'primevue/toast'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { useAuthStore } from '@/auth/authStore'
import { can } from '@/auth/permissions'
import { crumbState } from '@/components/breadcrumbs'
import { uploadedToast } from '@/components/upload/upload'
import UploadButton from '@/components/upload/UploadButton.vue'
import {
  DOCUMENT_MAX_UPLOAD_BYTES,
  DOCUMENT_MAX_UPLOAD_COUNT,
  uploadDocuments,
  type DocumentDetail,
  type DocumentUploadPayload,
} from '@/resources/documents'
import {
  EXPENSE_FILE_ACCEPT,
  EXPENSE_MAX_UPLOAD_BYTES,
  EXPENSE_MAX_UPLOAD_COUNT,
  uploadExpenses,
  type ExpenseDetail,
} from '@/resources/expenses'
import type { ProjectRow } from '@/resources/projects'
import DocumentUploadView from '@/views/documents/DocumentUploadView.vue'
import RunningProjectsView from '@/views/projects/RunningProjectsView.vue'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

/** The first name, else the login: a greeting by a UUID would be worse than none. */
const greetingName = computed(() => {
  const profile = auth.profile
  const first = profile?.first_name?.trim()
  return first || profile?.login || ''
})

/** A computed, not a bare `can()` call: `can()` instantiates the store each time. */
const canReadProjects = computed(() => can('totem.project.read'))

/** Why the last upload was refused, with the project it was for; cleared by the next. */
const uploadError = ref<string | null>(null)

/** The trail handed to every page opened from here. */
function trail(): ReturnType<typeof crumbState> {
  return crumbState([{ label: 'Dashboard', to: route.fullPath }])
}

function openProject(id: string): void {
  void router.push({ name: 'project-edit', params: { id }, state: trail() })
}

function openMovements(accountId: string): void {
  void router.push({ name: 'accounting-account-movements', params: { accountId }, state: trail() })
}

function openBudget(budgetId: string): void {
  void router.push({ name: 'accounting-budget-edit', params: { id: budgetId }, state: trail() })
}

/**
 * The expenses list on the project's account: `?account=` is its filter, so
 * it shows in the bar and can be cleared there -- what the count counts.
 */
function openExpenses(project: ProjectRow): void {
  if (!project.account) return
  void router.push({ name: 'accounting-expenses', query: { account: project.account.id } })
}

/** "1 expense", "12 expenses": the count button's accessible name. */
function expenseCountLabel(count: number): string {
  return `${count} expense${count === 1 ? '' : 's'}`
}

/**
 * The file manager, on the project's folder: `?folder=` is the key a click on
 * that folder in its panel writes, so the panel shows it selected.
 */
function openDocuments(project: ProjectRow): void {
  if (!project.document_folder) return
  void router.push({ name: 'documents', query: { folder: project.document_folder.id } })
}

/** UploadButton's argument order: the files first. Booked on the project's account. */
function invoiceUpload(project: ProjectRow): (files: File[]) => Promise<ExpenseDetail[]> {
  return (files) => uploadExpenses({ account: project.account?.id ?? null }, files)
}

/**
 * The Dialog's values, filed in the project's folder: added here as
 * DocumentsPage adds the folder picked in its panel, the form knowing no
 * folder.
 */
function documentUpload(
  project: ProjectRow,
): (files: File[], values: DocumentUploadPayload) => Promise<DocumentDetail[]> {
  return (files, values) =>
    uploadDocuments({ ...values, folder: project.document_folder?.id ?? null }, files)
}

/*
 * Raised by UploadButton, not by an `uploaded` handler: it must survive the
 * user leaving this page while the batch is sent (an OCR takes seconds).
 */
function invoiceToast(expenses: ExpenseDetail[]): ToastMessageOptions {
  return uploadedToast(
    expenses.map((expense) => expense.id),
    { list: 'accounting-expenses', form: 'accounting-expense-edit' },
  )
}

function documentToast(documents: DocumentDetail[]): ToastMessageOptions {
  return uploadedToast(
    documents.map((document) => document.id),
    { list: 'documents', form: 'document-edit' },
  )
}

/** `null` is UploadButton clearing the last refusal, on the next pick. */
function onUploadFailed(project: ProjectRow, message: string | null): void {
  uploadError.value = message ? `${project.name}: ${message}` : null
}
</script>

<template>
  <section class="page">
    <header class="page__header">
      <h1>Hello{{ greetingName ? `, ${greetingName}` : '' }}</h1>
    </header>

    <Message v-if="uploadError" severity="error" closable @close="uploadError = null">
      {{ uploadError }}
    </Message>

    <template v-if="canReadProjects">
      <h2 class="dashboard__section">Running projects</h2>

      <RunningProjectsView
        @open="openProject"
        @budget="openBudget"
        @movements="openMovements"
      >
        <template #actions="{ project, shortcuts }">
          <!-- Odoo's stat buttons: the groups stacked, each button a big icon
               beside a label on two lines -- the `\n` in each label, kept by
               `white-space: pre-line` below. Each group only when one of its
               buttons is allowed: an empty ButtonGroup would still take room. -->
          <div class="dashboard__stats">
            <ButtonGroup v-if="shortcuts.uploadInvoice || shortcuts.expenses">
              <UploadButton
                v-if="shortcuts.uploadInvoice"
                multiple
                outlined
                :label="'Upload\nInvoice'"
                icon="pi pi-upload"
                :upload="invoiceUpload(project)"
                :toast="invoiceToast"
                :accept="EXPENSE_FILE_ACCEPT"
                :max-bytes="EXPENSE_MAX_UPLOAD_BYTES"
                :max-count="EXPENSE_MAX_UPLOAD_COUNT"
                @failed="onUploadFailed(project, $event)"
              />
              <Button
                v-if="shortcuts.expenses"
                :label="`${project.expense_count ?? 0}\n${project.expense_count === 1 ? 'Invoice' : 'Invoices'}`"
                icon="pi pi-receipt"
                outlined
                class="dashboard__stat--count"
                :aria-label="expenseCountLabel(project.expense_count ?? 0)"
                :title="`View the ${expenseCountLabel(project.expense_count ?? 0)}`"
                @click="openExpenses(project)"
              />
            </ButtonGroup>

            <ButtonGroup v-if="shortcuts.uploadDocument || shortcuts.documents">
              <UploadButton
                v-if="shortcuts.uploadDocument"
                multiple
                outlined
                :label="'Upload\nDocument'"
                icon="pi pi-file-arrow-up"
                :upload="documentUpload(project)"
                :toast="documentToast"
                :max-bytes="DOCUMENT_MAX_UPLOAD_BYTES"
                :max-count="DOCUMENT_MAX_UPLOAD_COUNT"
                @failed="onUploadFailed(project, $event)"
              >
                <template #form="{ files, send, cancel, setTitle }">
                  <DocumentUploadView
                    :files="files"
                    :send="send"
                    @cancel="cancel"
                    @title="setTitle"
                  />
                </template>
              </UploadButton>
              <Button
                v-if="shortcuts.documents"
                :label="'View\nDocuments'"
                icon="pi pi-folder-open"
                outlined
                @click="openDocuments(project)"
              />
            </ButtonGroup>
          </div>
        </template>
      </RunningProjectsView>
    </template>
  </section>
</template>

<style scoped>
.dashboard__section {
  margin: 0 0 0.75rem;
  font-size: 1.125rem;
  font-weight: 600;
}

.dashboard__stats {
  display: grid;
  gap: 0.5rem;
}

/* The groups share one grid of columns, so stacked they line up. */
.dashboard__stats :deep(.p-buttongroup) {
  display: grid;
  grid-template-columns: repeat(2, 9.5rem);
}

/* Reached through :deep: UploadButton's <Button> is in its own template. */
.dashboard__stats :deep(.p-button) {
  justify-content: flex-start;
  gap: 0.75rem;
  min-height: 3.75rem;
  padding: 0.5rem 0.875rem;
  text-align: start;
}

.dashboard__stats :deep(.p-button-icon) {
  font-size: 1.5rem;
}

/* A block, so the `\n` breaks the line and ::first-line has a line to style. */
.dashboard__stats :deep(.p-button-label) {
  display: block;
  flex: none;
  white-space: pre-line;
  font-weight: normal;
  line-height: 1.25;
}

/* The count reads first, as in Odoo: the number bold, the noun under it. */
.dashboard__stat--count :deep(.p-button-label::first-line) {
  font-weight: 700;
}
</style>
