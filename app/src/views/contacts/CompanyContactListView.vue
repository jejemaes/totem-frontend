<script setup lang="ts">
/*
 * The persons of ONE company: the list at the bottom of a company's form.
 *
 * Deliberately smaller than a list screen, like BudgetLineListView: no filter
 * bar (a company holds a handful of persons) and NEVER `syncUrl` -- it sits
 * inside a form, on a page whose query string is not its own. The company is a
 * prop forced into every request as `?parent=`.
 *
 * Opening a row, or adding one, is only EMITTED: the host form owns the Dialog.
 * Here that host is ContactFormView itself, so owning the Dialog in this view
 * would mean importing ContactFormView back -- a circular import between the
 * two modules, where the form's self-reference is none. Deleting is done here,
 * like every list's trash.
 */
import Button from 'primevue/button'
import Message from 'primevue/message'
import { computed, ref, useTemplateRef } from 'vue'

import { ApiError } from '@/api/client'
import type { ListQuery, Page } from '@/api/list'
import { can } from '@/auth/permissions'
import DeleteButton from '@/components/list/DeleteButton.vue'
import Field from '@/components/list/Field.vue'
import type { ListRow } from '@/components/list/fields/types'
import ListView from '@/components/list/ListView.vue'
import {
  CONTACT_MEMBER_SORTABLE,
  deleteContact,
  displayName,
  listContacts,
  type ContactFilters,
  type ContactRow,
} from '@/resources/contacts'

const props = withDefaults(
  defineProps<{
    /** The company whose persons are listed. Fixed for the life of the view. */
    companyId: string
    pageSize?: number
  }>(),
  { pageSize: 10 },
)

const emit = defineEmits<{
  /** A row's pencil (its id), or "Add contact" (`null`): the host opens the form. */
  open: [id: string | null]
}>()

/** Computeds, not bare `can()` calls: see ContactListView. */
const canCreate = computed(() => can('totem.contact.create'))
const canUpdate = computed(() => can('totem.contact.update'))
const canDelete = computed(() => can('totem.contact.delete'))

/** The fetcher with the company forced in. */
function fetchPage(
  query: ListQuery<ContactFilters>,
  signal: AbortSignal,
): Promise<Page<ContactRow>> {
  return listContacts({ ...query, filters: { ...query.filters, parent: props.companyId } }, signal)
}

/** A <Field> slot is handed a generic row: displayName wants a contact. */
function contact(row: ListRow): ContactRow {
  return row as ContactRow
}

const list = useTemplateRef<{ reload(): Promise<void> }>('list')

const deleteError = ref<string | null>(null)

async function remove(row: ContactRow): Promise<void> {
  deleteError.value = null
  try {
    await deleteContact(row.id)
    void list.value?.reload()
  } catch (caught) {
    deleteError.value =
      caught instanceof ApiError ? caught.message : 'This contact could not be deleted.'
  }
}

defineExpose({ reload: (): Promise<void> => list.value?.reload() ?? Promise.resolve() })
</script>

<template>
  <div class="members">
    <Message v-if="deleteError" severity="error" :closable="false">{{ deleteError }}</Message>

    <!-- NEVER sync-url: it lives inside a form, on a page whose query string
         is not its own. `display_name` is read by the trash's message, outside
         any column. -->
    <ListView
      ref="list"
      :fetch-page="fetchPage"
      sort-field="last_name"
      :sortable="CONTACT_MEMBER_SORTABLE"
      :page-size="pageSize"
      paginator="compact"
      size="small"
      storage-key="company-contacts"
      :extra-fields="['display_name']"
      empty-text="No contact in this company yet."
    >
      <Field name="last_name" label="Last name" sortable />

      <Field name="first_name" label="First name" sortable />

      <Field name="email" label="Email" sortable>
        <template #default="{ value }">
          <a v-if="value" :href="`mailto:${value}`" class="link">{{ value }}</a>
          <span v-else class="muted">—</span>
        </template>
      </Field>

      <!-- `mobile` is not in the backend's ordering whitelist, so no `sortable`. -->
      <Field name="mobile" label="Mobile">
        <template #default="{ value }">
          <a v-if="value" :href="`tel:${value}`" class="link">{{ value }}</a>
          <span v-else class="muted">—</span>
        </template>
      </Field>

      <Field name="city" label="City" sortable :default-display="false" />

      <Field name="tags" widget="many2many_tags" label="Tags" :default-display="false" />

      <template #actions="{ row }">
        <Button
          v-if="canUpdate"
          icon="pi pi-pencil"
          text
          rounded
          size="small"
          severity="secondary"
          aria-label="Edit"
          @click="emit('open', row.id)"
        />
        <DeleteButton
          v-if="canDelete"
          label="Delete this contact?"
          :message="`“${displayName(contact(row))}” will be removed from the address book.`"
          size="small"
          @confirm="remove(contact(row))"
        />
      </template>
    </ListView>

    <div v-if="canCreate" class="members__footer">
      <Button label="Add contact" icon="pi pi-plus" size="small" text @click="emit('open', null)" />
    </div>
  </div>
</template>

<style scoped>
.members {
  display: grid;
  gap: 0.5rem;
}

.members__footer {
  display: flex;
}

.link {
  color: var(--p-primary-color);
}
</style>
