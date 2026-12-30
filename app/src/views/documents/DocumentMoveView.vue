<script setup lang="ts">
/*
 * Files the documents a filter matches in another folder, or in none: the
 * form of the bulk "Move" -- one field, the destination. No router: meant for
 * a Dialog, every way out is an event.
 *
 * A form with no record, like UserPasswordView: the create branch of
 * useResourceForm with a constant `id: () => null`, which brings FormView's
 * banners and the routing of a 422 for free -- a folder deleted in the
 * meantime lands on the field, an empty selection in the banner.
 *
 * The destination may be empty, and that is a destination: "taken out of any
 * folder", said by the placeholder and the help rather than refused. The
 * backend reads `folder: null` the same way.
 */
import { ApiError, NON_FIELD } from '@/api/client'
import type { FormData } from '@/components/form/context'
import Field from '@/components/form/fields/Field.vue'
import FormView from '@/components/form/FormView.vue'
import { useResourceForm, type ResourceForm } from '@/composables/useResourceForm'
import { searchDocumentFolders } from '@/resources/documentFolders'
import { moveDocuments, type DocumentFilters } from '@/resources/documents'

const props = defineProps<{
  /**
   * What is moved: a selection's filter -- the picked ids, or on "Select all"
   * the list's own criteria. Fixed for the life of the view: the host
   * remounts it per open (`:key`).
   */
  filter: DocumentFilters
}>()

const emit = defineEmits<{
  /** Moved: the destination, `null` for none. */
  saved: [folder: string | null]
  cancel: []
  /** The heading for whoever frames this form -- a Dialog's header. */
  title: [title: string]
}>()

/** The one key of the body this form decides; `null` is a destination. */
function destination(values: FormData): string | null {
  return typeof values.folder === 'string' ? values.folder : null
}

/**
 * The backend refuses the SELECTION on a `filters` key -- an unfiltered
 * "Select all" is every document. This form has no such field: left there,
 * the banner said "Please fix the fields in error." over a form showing none.
 * Moved to the banner, where a message about what is moved belongs.
 */
function selectionRefusalInBanner(caught: unknown): unknown {
  if (!(caught instanceof ApiError) || !caught.fields?.filters) return caught
  const { filters, ...byField } = caught.fields
  return new ApiError(caught.message, caught.status, { ...byField, [NON_FIELD]: filters })
}

/** The folder sent, kept for `saved`: useResourceForm hands back no record here. */
let moved: string | null = null

const form: ResourceForm = useResourceForm<void>({
  // NOT the documents' ids: an id would send `save` down the update branch.
  id: () => null,
  defaults: { folder: null },
  toForm: () => ({}),
  create: async (values) => {
    moved = destination(values)
    try {
      await moveDocuments(props.filter, moved)
    } catch (caught) {
      throw selectionRefusalInBanner(caught)
    }
  },
  // UNREACHABLE: `id` is always null, so `save` always creates.
  update: () => Promise.reject(new Error('A move is not edited, it is made again.')),
  onSaved: () => emit('saved', moved),
})

/** Declared once, outside the template: see AccountMovementListView. */
const FOLDER_OPTIONS = { fetch: searchDocumentFolders, placeholder: 'No folder' }
</script>

<template>
  <FormView
    :form="form"
    title="Move documents"
    mode="dialog"
    create-label="Move"
    :skeleton="1"
    @cancel="emit('cancel')"
    @title="emit('title', $event)"
  >
    <Field
      name="folder"
      widget="many2one"
      label="Destination folder"
      :options="FOLDER_OPTIONS"
      help="Empty: the documents are taken out of any folder."
    />
  </FormView>
</template>
