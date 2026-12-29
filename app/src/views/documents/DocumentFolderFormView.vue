<script setup lang="ts">
import { computed, ref } from 'vue'

import type { FormData } from '@/components/form/context'
import Field from '@/components/form/fields/Field.vue'
import type { FieldValue } from '@/components/form/fields/types'
import FormView from '@/components/form/FormView.vue'
import { useResourceForm } from '@/composables/useResourceForm'
import {
  createDocumentFolder,
  fetchDocumentFolder,
  searchDocumentFolders,
  updateDocumentFolder,
  type DocumentFolderDetail,
  type DocumentFolderRef,
  type DocumentFolderUpdatePayload,
} from '@/resources/documentFolders'

/*
 * One document folder, created or edited inside the Dialog of
 * DocumentFolderTreeView -- so `mode="dialog"`, and no route of its own.
 *
 * MOVING a folder is editing its `parent` here: the backend moves its
 * documents and subfolders with it, and refuses on `parent` a move that would
 * make a cycle or a sixth level -- shown under that field like any 422.
 *
 * `parentEditable` is off for the root of a rooted file manager: moving the
 * folder the manager is confined to would move it out from under the manager
 * itself, and there is no panel above it to show where it went.
 */
const props = withDefaults(
  defineProps<{
    /** `null` creates. */
    id: string | null
    /** The parent a NEW folder starts in; `null` for one at the top. */
    parent?: DocumentFolderRef | null
    parentEditable?: boolean
  }>(),
  { parent: null, parentEditable: true },
)

const emit = defineEmits<{
  saved: [folder: DocumentFolderDetail, mode: 'create' | 'edit']
  cancel: []
  /** The heading for the Dialog. */
  title: [title: string]
}>()

function text(value: FieldValue): string | null {
  return typeof value === 'string' ? value : null
}

/**
 * The parent of the loaded record, nested: the draft only carries its id, and
 * the dropdown needs a label for it before it is ever opened.
 */
const parentRecord = ref<DocumentFolderRef | null>(props.parent)

/** Only the keys <Form> reports as edited reach the PATCH. */
function updatePayload(changed: FormData): DocumentFolderUpdatePayload {
  const body: DocumentFolderUpdatePayload = {}
  if ('name' in changed) body.name = text(changed.name) ?? ''
  if ('parent' in changed) body.parent = text(changed.parent)
  return body
}

const form = useResourceForm<DocumentFolderDetail>({
  id: () => props.id,
  defaults: { name: null, parent: props.parent?.id ?? null },
  toForm: (folder) => ({ name: folder.name, parent: folder.parent?.id ?? null }),
  fetchOne: fetchDocumentFolder,
  onLoaded: (folder) => {
    // A create is handed no record, or a partial one without `parent`.
    parentRecord.value = folder && 'parent' in folder ? (folder.parent ?? null) : props.parent
  },
  create: (values) =>
    createDocumentFolder({ name: text(values.name) ?? '', parent: text(values.parent) }),
  update: (id, changed) => updateDocumentFolder(id, updatePayload(changed)),
  notFoundMessage: 'This folder no longer exists.',
  onSaved: (folder, mode) => emit('saved', folder, mode),
})

const { isNew, data } = form

const title = computed(() =>
  isNew.value ? 'New folder' : (text(data.value?.name ?? null) ?? 'Folder'),
)

/*
 * Declared once, outside the template: an object literal naming a binding is
 * rebuilt on every render, and the dropdown would take each for a new loader.
 */
const parentOptions = computed(() => ({
  fetch: searchDocumentFolders,
  record: parentRecord.value,
  placeholder: 'At the top',
}))
</script>

<template>
  <FormView
    :form="form"
    :title="title"
    mode="dialog"
    :skeleton="2"
    create-label="Add"
    @cancel="emit('cancel')"
    @title="emit('title', $event)"
  >
    <Field
      name="name"
      widget="string"
      label="Name"
      required
      :options="{ maxLength: 256, placeholder: 'Invoices 2026' }"
    />

    <Field
      name="parent"
      widget="many2one"
      label="Parent folder"
      :readonly="!parentEditable"
      :options="parentOptions"
      :help="
        parentEditable
          ? 'Empty for a folder at the top. Its documents and subfolders move with it.'
          : 'The top folder of this file manager: it stays where it is.'
      "
    />
  </FormView>
</template>
