<script setup lang="ts">
/*
 * /documents/documents: the page chrome around the file manager -- the folder
 * panel beside the documents, as cards or a table (DocumentFileManager,
 * over every folder: no root) -- and the ONE place that knows what opening a
 * record means here -- a route push.
 *
 * No "New": a document is created as one of two TYPES, so the header offers
 * "Upload" and "New text". "New text" is a route to the create form, whose
 * type the route fixes. "Upload" picks up to twenty files and uploads them
 * with shared tags, contact and user (UploadButton framing DocumentUploadView).
 * The batch is filed in the folder selected in the panel -- none on "All
 * documents" and "No folder". The view reloads, and a toast counts them,
 * linking to the one's edit form -- where the rest is filled in -- or to the
 * view narrowed to them (`?id=a,b`).
 *
 * List or cards is `?view_type=`, owned HERE, as on UsersPage.
 *
 * The folder shown is PUBLISHED as this page's breadcrumbs (publishCrumbs),
 * on every pick in the panel: a document opened from a folder then reads
 * `Documents / Invoices / 2026 / Scan.pdf`, each step leading back to that
 * folder's content. Without it the form showed `Documents` alone -- leading
 * back to the right folder, but naming none. Published rather than drawn: the
 * panel already shows where the user is on this page.
 */
import Button from 'primevue/button'
import Message from 'primevue/message'
import type { ToastMessageOptions } from 'primevue/toast'
import { computed, onScopeDispose, ref, useTemplateRef, watchEffect } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { can } from '@/auth/permissions'
import { publishCrumbs, unpublishCrumbs } from '@/components/breadcrumbs'
import ViewSwitcher from '@/components/ViewSwitcher.vue'
import { VIEW_TYPE_KEY, type ViewType } from '@/components/viewSwitcher'
import { uploadedToast } from '@/components/upload/upload'
import UploadButton from '@/components/upload/UploadButton.vue'
import { useViewType } from '@/composables/useViewType'
import DocumentFileManager from '@/containers/DocumentFileManager.vue'
import {
  DOCUMENT_MAX_UPLOAD_BYTES,
  DOCUMENT_MAX_UPLOAD_COUNT,
  uploadDocuments,
  type DocumentDetail,
  type DocumentUploadPayload,
} from '@/resources/documents'
import { folderCrumbs, type FileManagerSelection } from '@/views/documents/documentFolderTree'
import DocumentUploadView from '@/views/documents/DocumentUploadView.vue'

const route = useRoute()
const router = useRouter()

/** A computed, not a bare `can()` call: `can()` instantiates the store each time. */
const canCreate = computed(() => can('totem.document.create'))

/** `null` until the first response: no count flashing before it is known. */
const total = ref<number | null>(null)

/** Cards first: a document is recognised by its preview before its name. */
const VIEWS: readonly ViewType[] = ['card', 'list']

/** A switch keeps the filters and the folder, and goes back to page 1: see viewTypeQuery. */
const { viewType, setViewType } = useViewType(VIEWS)

/** Narrowed for the file manager: VIEWS offers no chart, so anything else is the table. */
const managerViewType = computed<'card' | 'list'>(() =>
  viewType.value === 'card' ? 'card' : 'list',
)

/** Why the last upload was refused; cleared by the next pick. */
const uploadError = ref<string | null>(null)

/** The folder shown, and where an upload goes: reported by the file manager. */
const selection = ref<FileManagerSelection>({ label: '', uploadFolder: null, steps: [] })

/** The list at a folder's query: the view kept, every other filter dropped. */
function folderHref(query: Record<string, string>): string {
  return router.resolve({ path: route.path, query: { [VIEW_TYPE_KEY]: viewType.value, ...query } })
    .fullPath
}

/*
 * Re-published on every pick and every address change: the last crumb is
 * the address as it stands. Only on this page's own path: on the way to a
 * form, `route` already points at it before this page is disposed, and the
 * trail must not be published under the form's path -- nor unpublished from
 * it, erasing the form's own.
 */
const listPath = route.path
watchEffect(() => {
  if (route.path !== listPath) return
  publishCrumbs(
    listPath,
    folderCrumbs(
      String(route.meta.title ?? 'Documents'),
      selection.value.steps,
      folderHref,
      route.fullPath,
    ),
  )
})
onScopeDispose(() => unpublishCrumbs(listPath))

/**
 * UploadButton's argument order: the files first. The folder is read at SEND
 * time, so a folder picked while the upload's form was open is the one used.
 */
function upload(files: File[], values: DocumentUploadPayload): Promise<DocumentDetail[]> {
  return uploadDocuments({ ...values, folder: selection.value.uploadFolder }, files)
}

/** The file manager reloads whichever view it has mounted. */
const view = useTemplateRef<{ reload(): Promise<void> }>('view')

/**
 * Raised by UploadButton, not by `onUploaded`: it must survive the user
 * leaving this page while the batch is sent.
 */
function uploadToast(documents: DocumentDetail[]): ToastMessageOptions {
  return uploadedToast(
    documents.map((document) => document.id),
    { list: 'documents', form: 'document-edit' },
  )
}

function openRecord(id: string): void {
  // route.query carried along, so Back from the form lands on the same page,
  // view and filters.
  void router.push({ name: 'document-edit', params: { id }, query: route.query })
}
</script>

<template>
  <section class="page">
    <header class="page__header">
      <div>
        <h1>Documents</h1>
        <p class="page__subtitle">
          <template v-if="total !== null">
            {{ total }} document{{ total === 1 ? '' : 's' }}
            <template v-if="selection.label"> · {{ selection.label }}</template>
          </template>
        </p>
      </div>

      <div class="documents__actions">
        <ViewSwitcher :model-value="viewType" :views="VIEWS" @update:model-value="setViewType" />

        <template v-if="canCreate">
          <RouterLink :to="{ name: 'document-text-create', query: route.query }">
            <Button label="New text" icon="pi pi-pencil" outlined />
          </RouterLink>
          <UploadButton
            multiple
            :upload="upload"
            :toast="uploadToast"
            :max-bytes="DOCUMENT_MAX_UPLOAD_BYTES"
            :max-count="DOCUMENT_MAX_UPLOAD_COUNT"
            @uploaded="view?.reload()"
            @failed="uploadError = $event"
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
        </template>
      </div>
    </header>

    <Message v-if="uploadError" severity="error" closable @close="uploadError = null">
      {{ uploadError }}
    </Message>

    <DocumentFileManager
      ref="view"
      :view-type="managerViewType"
      sync-url
      @open="openRecord"
      @loaded="total = $event"
      @selection="selection = $event"
    />
  </section>
</template>

<style scoped>
.documents__actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
</style>
