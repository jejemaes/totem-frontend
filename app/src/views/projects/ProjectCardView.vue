<script setup lang="ts">
/*
 * The projects as cards, on the SAME source as ProjectListView --
 * projectSource.ts: the fetch, the sort, the filters, and the "⋮" (Archive,
 * Restore). A switch between the two keeps the filters, and a project does the
 * same things however it is drawn.
 *
 * Router-free like every view: a click on a card emits `open`, and the page
 * decides it is a route push.
 */
import Tag from 'primevue/tag'
import { useTemplateRef } from 'vue'

import CardView from '@/components/card/CardView.vue'
import Field from '@/components/card/Field.vue'
import EmptyState from '@/components/EmptyState.vue'
import { useRecordFilters } from '@/composables/useRecordFilters'
import { displayContact } from '@/resources/contacts'
import {
  PROJECT_STATUS_BADGES,
  projectStatusLabel,
  type ProjectFilters,
  type ProjectStatus,
} from '@/resources/projects'
import { displayUser } from '@/resources/users'

import { PROJECT_SOURCE } from './projectSource'

const props = withDefaults(
  defineProps<{
    /** Mirror page and filters in the query string. ONLY the routed page sets it. */
    syncUrl?: boolean
    pageSize?: number
  }>(),
  { syncUrl: false, pageSize: 12 },
)

const emit = defineEmits<{
  /** A click on a card: what that means is up to the caller. */
  open: [id: string]
  /** Every settled response, so the caller can show the count in its header. */
  loaded: [total: number]
}>()

// The container's set: its bar writes it, this view reads it (its empty block).
const { filters, activeFilters } = useRecordFilters<ProjectFilters>(
  PROJECT_SOURCE.filterFields,
  { syncUrl: props.syncUrl },
)

/*
 * Declared once, outside the template: an object literal naming a binding is
 * rebuilt on every render, and each new one is a new prop for every card.
 */
const USER = { relationDisplay: displayUser }
const CONTACT = { relationDisplay: displayContact }

/** The badge of a status; created, with no colour of its own, reads neutral. */
function statusSeverity(status: unknown): string {
  return PROJECT_STATUS_BADGES[status as Exclude<ProjectStatus, 'created'>] ?? 'secondary'
}

const cards = useTemplateRef<{ reload(): Promise<void> }>('cards')

defineExpose({ reload: (): Promise<void> => cards.value?.reload() ?? Promise.resolve() })
</script>

<template>
  <CardView
    ref="cards"
    :source="PROJECT_SOURCE"
    :filters="filters"
    :page-size="pageSize"
    :sync-url="syncUrl"
    empty-text="No project."
    @click="emit('open', String($event.id))"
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

    <!-- The code on the name's line, pushed to its end: read together, as a
         project is named `CODE · Name` everywhere else. -->
    <template #title>
      <div class="project-cards__title">
        <Field name="name" class="project-cards__name" />
        <Field name="code" class="project-cards__code">
          <template #default="{ value }"><code>{{ value }}</code></template>
        </Field>
      </div>
    </template>

    <template #content>
      <div class="project-cards__details">
        <Field name="user" widget="many2one" label="Responsible" :options="USER" />
        <Field name="contact" widget="many2one" label="Contact" :options="CONTACT" />
        <!-- A dash without a budget or an account: never a 0 nobody planned. -->
        <Field name="total_planned_amount" widget="monetary" label="Planned" />
        <Field name="total_practical_amount" widget="monetary" label="Actual" />
      </div>
    </template>

    <!-- Read off the record, not <Field>s: both are in the source's
         `extraFields` already. Archived shows only when it is: an active
         project is the common case, and the status says more. -->
    <template #footer="{ data }">
      <div class="project-cards__tags">
        <Tag :value="projectStatusLabel(data.status)" :severity="statusSeverity(data.status)" />
        <Tag v-if="!data.active" value="Archived" severity="secondary" />
      </div>
    </template>
  </CardView>
</template>

<style scoped>
.project-cards__title {
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
}

.project-cards__name {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.project-cards__code {
  flex: none;
  font-size: 0.875rem;
  font-weight: normal;
  color: var(--app-muted);
}

.project-cards__details {
  display: grid;
  gap: 0.25rem;
}

.project-cards__tags {
  display: flex;
  gap: 0.5rem;
}
</style>
