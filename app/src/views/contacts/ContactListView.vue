<script setup lang="ts">
/*
 * The contact table -- and NOTHING that ties it to a route: no useRoute, no
 * RouterLink, no page header. The routed page decides what opening a row
 * means; a Dialog can decide something else. The fetch, the sort and the
 * filters are CONTACT_SOURCE's (contactSource.ts), the filter bar its
 * container's. See ContactTagListView for the contract in full.
 */
import Avatar from 'primevue/avatar'
import Button from 'primevue/button'
import Tag from 'primevue/tag'
import { computed, useTemplateRef } from 'vue'

import { can } from '@/auth/permissions'
import Field from '@/components/list/Field.vue'
import type { ListRow } from '@/components/list/fields/types'
import ListView from '@/components/list/ListView.vue'
import { useRecordFilters } from '@/composables/useRecordFilters'
import { displayName, initials, type ContactFilters, type ContactRow } from '@/resources/contacts'

import { CONTACT_SOURCE } from './contactSource'

const props = withDefaults(
  defineProps<{
    /** Mirror page, sort and filters in the query string. ONLY the routed page sets it. */
    syncUrl?: boolean
    pageSize?: number
  }>(),
  { syncUrl: false, pageSize: 10 },
)

const emit = defineEmits<{
  /** The edit button of a row: what that means is up to the caller. */
  open: [id: string]
  /** Every settled response, so the caller can show the count in its header. */
  loaded: [total: number]
}>()

/**
 * The actions are hidden without their scope, like the menu entries. Computeds
 * rather than direct calls from the template: `can()` instantiates the store on
 * every evaluation, and the pencil is evaluated once per row.
 */
const canUpdate = computed(() => can('totem.contact.update'))

// The container's set: its bar writes it, this view reads it (its empty block).
const { filters } = useRecordFilters<ContactFilters>(
  CONTACT_SOURCE.filterFields,
  { syncUrl: props.syncUrl },
)

/** A <Field> slot is handed a generic row: the helpers below want a contact. */
function contact(row: ListRow): ContactRow {
  return row as ContactRow
}

const list = useTemplateRef<{ reload(): Promise<void> }>('list')

defineExpose({ reload: (): Promise<void> => list.value?.reload() ?? Promise.resolve() })
</script>

<template>
  <ListView
    ref="list"
    :source="CONTACT_SOURCE"
    :filters="filters"
    :page-size="pageSize"
    :sync-url="syncUrl"
    storage-key="contacts"
    @loaded="emit('loaded', $event)"
  >
    <template #empty>
      <div class="table-empty">
        <i class="pi pi-address-book" />
        <p v-if="filters.search">No contact matches “{{ filters.search }}”.</p>
        <p v-else>No contact yet.</p>
      </div>
    </template>

    <!-- `display_name`, the backend's own default ordering: the name of a
         company, the first and last names of a person, in one column. A
         company's avatar is a building rather than letters. -->
    <Field name="display_name" label="Name" sortable :fields="['display_name', 'is_company']">
      <template #default="{ row }">
        <div class="contact-cell">
          <Avatar
            v-if="contact(row).is_company"
            icon="pi pi-building"
            shape="circle"
            aria-label="Company"
          />
          <Avatar v-else :label="initials(contact(row))" shape="circle" />
          <span class="contact-cell__name">{{ displayName(contact(row)) }}</span>
        </div>
      </template>
    </Field>

    <!-- A badge rather than a check mark: "Company" / "Person" reads at a
         glance, where a boolean cell would leave the user to guess which way
         round an unticked box goes. -->
    <Field name="is_company" label="Type" sortable :width="10">
      <template #default="{ value }">
        <Tag :value="value ? 'Company' : 'Person'" :severity="value ? 'info' : 'secondary'" />
      </template>
    </Field>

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

    <Field name="city" label="City" sortable />

    <!-- Companies only, so mostly empty on a mixed list: off until ticked in
         the cog. The backend does not whitelist it in `?ordering=`. -->
    <Field name="vat" label="VAT" :default-display="false" />

    <!-- A relation: the backend cannot order on it. -->
    <Field name="tags" widget="many2many_tags" label="Tags" />

    <template #actions="{ row }">
      <Button
        v-if="canUpdate"
        icon="pi pi-pencil"
        text
        rounded
        severity="secondary"
        aria-label="Edit"
        @click="emit('open', row.id)"
      />
    </template>
  </ListView>
</template>

<style scoped>
.contact-cell {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.contact-cell__name {
  font-weight: 500;
}

.table-empty {
  display: grid;
  justify-items: center;
  gap: 0.5rem;
  padding: 2rem 0;
  color: var(--app-muted);
}

.table-empty i {
  font-size: 1.5rem;
}

.link {
  color: var(--p-primary-color);
}
</style>
