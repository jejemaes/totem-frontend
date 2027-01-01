<script setup lang="ts">
/*
 * The running projects, one wide card each: on the left the name and code,
 * the edit button and the totals; on the right whatever the caller puts in
 * `#actions`, handed the project and its shortcuts (projectShortcuts.ts: which
 * buttons its options and the user's scopes allow).
 *
 * Router-free like every view: the edit button emits `open`, "Planned" emits
 * `budget` and "Actual" `movements` -- each a link only when its shortcut
 * allows, plain figures otherwise. The buttons that upload are the PAGE's, in
 * the slot: an upload's success toast links to a route, which only a page may
 * name.
 *
 * Not a <CardView>: that one pages a grid under a filter bar, with a "⋮" per
 * card. This is a short, fixed list -- every running project the user may
 * read, active only -- read in one request, and a card here is a row of
 * buttons, not a record to open.
 */
import Button from 'primevue/button'
import Card from 'primevue/card'
import Message from 'primevue/message'
import Skeleton from 'primevue/skeleton'
import { storeToRefs } from 'pinia'
import { onMounted, onScopeDispose, ref } from 'vue'

import { ApiError } from '@/api/client'
import { MAX_PAGE_SIZE } from '@/api/list'
import { can } from '@/auth/permissions'
import { useSystemStore } from '@/auth/systemStore'
import EmptyState from '@/components/EmptyState.vue'
import { formatMonetary } from '@/resources/currencies'
import { listProjects, type ProjectRow } from '@/resources/projects'

import { projectShortcuts, type ProjectShortcuts } from './projectShortcuts'

const emit = defineEmits<{
  /** The edit button of a card: what that means is up to the caller. */
  open: [id: string]
  /** "Planned", clicked: the project's budget. */
  budget: [budgetId: string]
  /** "Actual", clicked: the movements of the project's account. */
  movements: [accountId: string]
}>()

defineSlots<{
  /** The card's buttons, on its right. */
  actions?(scope: { project: ProjectRow; shortcuts: ProjectShortcuts }): unknown
}>()

/** What a card reads: the totals, and what the project generated for its buttons. */
const FIELDS = [
  'id',
  'code',
  'name',
  'account',
  'budget',
  'document_folder',
  'total_planned_amount',
  'total_practical_amount',
  'expense_count',
] as const satisfies readonly (keyof ProjectRow)[]

const projects = ref<ProjectRow[]>([])
const loading = ref(true)
const error = ref<string | null>(null)

const { defaultCurrency } = storeToRefs(useSystemStore())

/** The race-ticket idiom (see useResourceList): the last load wins. */
let seq = 0
let inFlight: AbortController | null = null
onScopeDispose(() => inFlight?.abort())

async function reload(): Promise<void> {
  const ticket = ++seq
  inFlight?.abort()
  const controller = new AbortController()
  inFlight = controller
  loading.value = true
  error.value = null
  try {
    // One page, the largest: the projects RUNNING at once are few, and a
    // paginator on a dashboard would hide the ones past it.
    const page = await listProjects(
      {
        page: 1,
        pageSize: MAX_PAGE_SIZE,
        ordering: 'code',
        filters: { status: 'running', active: true },
        fields: FIELDS,
      },
      controller.signal,
    )
    if (ticket !== seq) return
    projects.value = page.results
  } catch (caught) {
    if (ticket !== seq || controller.signal.aborted) return
    error.value = caught instanceof ApiError ? caught.message : 'The projects could not be loaded.'
  } finally {
    if (ticket === seq) loading.value = false
  }
}

onMounted(reload)

/**
 * Per project, asked on every render: cheap, and `can()` follows the token's
 * scopes when they are rotated -- a computed map would go stale on them.
 */
function shortcutsOf(project: ProjectRow): ProjectShortcuts {
  return projectShortcuts(project, can)
}

/** In the deployment's currency, as the list and the cards show it. */
function amount(value: unknown): string {
  return formatMonetary(value, defaultCurrency.value) ?? '—'
}

defineExpose({ reload })
</script>

<template>
  <div class="running-projects">
    <Message v-if="error" severity="error">
      {{ error }}
      <Button label="Retry" size="small" severity="danger" text @click="reload" />
    </Message>

    <template v-else-if="loading && !projects.length">
      <Skeleton v-for="index in 2" :key="index" height="8rem" />
    </template>

    <EmptyState
      v-else-if="!projects.length"
      icon="pi pi-briefcase"
      noun="project"
      none="No running project."
    />

    <!-- A <template> around the v-for: v-else and v-for on one element would
         run the v-else first, with no `project` in scope. -->
    <template v-else>
      <Card v-for="project in projects" :key="project.id" class="running-project">
        <template #content>
          <div class="running-project__body">
            <div class="running-project__main">
              <div class="running-project__title">
                <span class="running-project__name">{{ project.name }}</span>
                <code class="running-project__code">{{ project.code }}</code>
                <Button
                  v-if="shortcutsOf(project).edit"
                  icon="pi pi-pencil"
                  text
                  rounded
                  size="small"
                  severity="secondary"
                  aria-label="Edit"
                  title="Edit"
                  @click="emit('open', project.id)"
                />
              </div>

              <!-- A total shows only when the project generated what it reads:
                   no budget is not a budget planning 0. A link when its page
                   may be opened, a plain figure otherwise. -->
              <div v-if="project.budget || project.account" class="running-project__totals">
                <component
                  :is="shortcutsOf(project).budget ? 'button' : 'div'"
                  v-if="project.budget"
                  class="running-project__total"
                  :class="{ 'running-project__total--link': shortcutsOf(project).budget }"
                  :type="shortcutsOf(project).budget ? 'button' : undefined"
                  :title="shortcutsOf(project).budget ? 'View the budget' : undefined"
                  @click="shortcutsOf(project).budget && emit('budget', project.budget.id)"
                >
                  <span class="running-project__label">Planned</span>
                  <span class="running-project__amount">{{ amount(project.total_planned_amount) }}</span>
                </component>
                <component
                  :is="shortcutsOf(project).movements ? 'button' : 'div'"
                  v-if="project.account"
                  class="running-project__total"
                  :class="{ 'running-project__total--link': shortcutsOf(project).movements }"
                  :type="shortcutsOf(project).movements ? 'button' : undefined"
                  :title="shortcutsOf(project).movements ? 'View the movements' : undefined"
                  @click="shortcutsOf(project).movements && emit('movements', project.account.id)"
                >
                  <span class="running-project__label">Actual</span>
                  <span class="running-project__amount">{{ amount(project.total_practical_amount) }}</span>
                </component>
              </div>
            </div>

            <div v-if="$slots.actions" class="running-project__actions">
              <slot name="actions" :project="project" :shortcuts="shortcutsOf(project)" />
            </div>
          </div>
        </template>
      </Card>
    </template>
  </div>
</template>

<style scoped>
.running-projects {
  display: grid;
  gap: 1rem;
}

.running-project__body {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1rem 2rem;
}

.running-project__main {
  display: grid;
  gap: 0.75rem;
  min-width: 0;
}

.running-project__title {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 1.125rem;
  font-weight: 600;
}

.running-project__name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.running-project__code {
  flex: none;
  font-size: 0.875rem;
  font-weight: normal;
  color: var(--app-muted);
}

.running-project__totals {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1.5rem;
}

/* A <button> when it leads somewhere: reset to read as the figure it is. */
.running-project__total {
  display: grid;
  gap: 0.25rem;
  padding: 0.25rem 0.5rem;
  margin: -0.25rem -0.5rem;
  border: none;
  border-radius: var(--p-content-border-radius);
  background: none;
  color: inherit;
  font: inherit;
  text-align: start;
}

.running-project__total--link {
  cursor: pointer;
}

.running-project__total--link:hover,
.running-project__total--link:focus-visible {
  background: var(--app-inset);
}

.running-project__total--link:hover .running-project__amount {
  color: var(--p-primary-color);
}

.running-project__label {
  font-size: 0.875rem;
  color: var(--app-muted);
}

.running-project__amount {
  font-size: 1.25rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

/* The button groups, on the right of the card; under its totals when narrow. */
.running-project__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
}
</style>
