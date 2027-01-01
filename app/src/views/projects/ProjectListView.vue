<script setup lang="ts">
/*
 * The project table -- and NOTHING that ties it to a route. The fetch, the
 * sort, the filters and the row's Archive / Restore are PROJECT_SOURCE's
 * (projectSource.ts), the filter bar its container's. See ContactTagListView
 * for the contract in full.
 *
 * Code, name and responsible are shown by default; the contact, the status, its
 * dates, the account, the totals and the archiving are one tick away in the
 * cog -- the cards already show the status.
 */
import Button from 'primevue/button'
import Tag from 'primevue/tag'
import { computed, useTemplateRef } from 'vue'

import { can } from '@/auth/permissions'
import EmptyState from '@/components/EmptyState.vue'
import Field from '@/components/list/Field.vue'
import ListView from '@/components/list/ListView.vue'
import { useRecordFilters } from '@/composables/useRecordFilters'
import { displayAccount } from '@/resources/accounts'
import { displayContact } from '@/resources/contacts'
import {
  PROJECT_STATUS_BADGES,
  PROJECT_STATUS_CHOICES,
  type ProjectFilters,
} from '@/resources/projects'
import { displayUser } from '@/resources/users'

import { PROJECT_SOURCE } from './projectSource'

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

/** A computed, not a bare `can()` call: see ContactListView. */
const canUpdate = computed(() => can('totem.project.update'))

// The container's set: its bar writes it, this view reads it (its empty block).
const { filters, activeFilters } = useRecordFilters<ProjectFilters>(
  PROJECT_SOURCE.filterFields,
  { syncUrl: props.syncUrl },
)

/*
 * Declared once, outside the template: an object literal naming a binding is
 * rebuilt on every render, and each new one is new props for its <Field> --
 * which re-registers, and re-renders the list (see AccountMovementListView).
 */
const USER = { relationDisplay: displayUser }
const ACCOUNT = { relationDisplay: displayAccount }
const CONTACT = { relationDisplay: displayContact }
const STATUS = { choices: [...PROJECT_STATUS_CHOICES], badges: PROJECT_STATUS_BADGES }

const list = useTemplateRef<{ reload(): Promise<void> }>('list')

defineExpose({ reload: (): Promise<void> => list.value?.reload() ?? Promise.resolve() })
</script>

<template>
  <ListView
    ref="list"
    :source="PROJECT_SOURCE"
    :filters="filters"
    :page-size="pageSize"
    :sync-url="syncUrl"
    storage-key="projects"
    @loaded="emit('loaded', $event)"
  >
    <template #empty>
      <EmptyState
        icon="pi pi-briefcase"
        noun="project"
        :search="filters.search"
        :filtered="activeFilters.length > 0"
      />
    </template>

    <Field name="code" label="Code" sortable :width="15" :options="{ styling: 'code' }" />

    <Field name="name" label="Name" sortable />

    <Field name="user" widget="many2one" label="Responsible" :options="USER" :width="15" />

    <Field name="contact" widget="many2one" label="Contact" :options="CONTACT" :width="15"
           :default-display="false" />

    <Field name="status" widget="selection_badge" label="Status" sortable :width="10"
           :options="STATUS" :default-display="false" />

    <Field name="date_start" widget="datetime" label="Started" sortable :width="14"
           :default-display="false" />

    <Field name="date_end" widget="datetime" label="Finished" sortable :width="14"
           :default-display="false" />

    <Field name="account" widget="many2one" label="Account" :options="ACCOUNT"
           :default-display="false" />

    <!-- Virtual on the backend, so never sortable; empty without a budget or
         an account, rather than a 0 the project never planned. -->
    <Field name="total_planned_amount" widget="monetary" label="Planned" :width="12"
           :default-display="false" />

    <Field name="total_practical_amount" widget="monetary" label="Actual" :width="12"
           :default-display="false" />

    <Field name="active" label="Active" sortable :width="10" :default-display="false">
      <template #default="{ value }">
        <Tag :value="value ? 'Active' : 'Archived'" :severity="value ? 'success' : 'secondary'" />
      </template>
    </Field>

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
