<script setup lang="ts">
/*
 * /accounting/budgets/:id/chart: the page chrome around BudgetPositionChartView,
 * scoped to the budget in the path.
 *
 * The budget is fetched here ONLY for the heading and its totals: the chart
 * reaches the positions through the id alone, so a failed fetch costs the
 * title, never the chart.
 *
 * The container is keyed on the budget: vue-router reuses this page when only
 * the param changes, and the view reads its budget once. The filter bar is
 * RecordBrowser's, over BUDGET_POSITION_SOURCE.
 */
import { computed, onScopeDispose, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import type { Crumb } from '@/components/breadcrumbs'
import Breadcrumbs from '@/components/Breadcrumbs.vue'
import RecordBrowser from '@/containers/RecordBrowser.vue'
import { formatAmount } from '@/resources/accounts'
import { fetchBudget, type BudgetDetail } from '@/resources/budgets'
import { BUDGET_POSITION_SOURCE } from '@/views/accounting/budgetPositionSource'
import BudgetPositionChartView from '@/views/accounting/BudgetPositionChartView.vue'

const route = useRoute()
const router = useRouter()

/**
 * The trail when the entry carries none (a typed URL, a shared link). No query
 * carried: the budgets list reads `?name=` as ITS filter, and this page writes
 * `?name=` as the positions'.
 */
const FALLBACK_CRUMBS: Crumb[] = [
  { label: 'Budgets', to: router.resolve({ name: 'accounting-budgets' }).fullPath },
]

const budgetId = computed(() => String(route.params.id))

/** `null` until the first response: no count flashing before it is known. */
const groupCount = ref<number | null>(null)
const budget = ref<BudgetDetail | null>(null)

// The race-ticket idiom of useResourceList: an older response landing last
// must not title the page after the previous budget.
let seq = 0
let inFlight: AbortController | null = null

async function loadBudget(id: string): Promise<void> {
  const ticket = ++seq
  inFlight?.abort()
  const controller = new AbortController()
  inFlight = controller
  if (budget.value?.id !== id) budget.value = null
  try {
    const loaded = await fetchBudget(id, controller.signal)
    if (ticket === seq) budget.value = loaded
  } catch {
    // Deliberately swallowed: the heading falls back to a generic one, and the
    // chart below reports its own errors -- a 404 there says it better.
  }
}

watch(budgetId, (id) => void loadBudget(id), { immediate: true })
onScopeDispose(() => inFlight?.abort())

const title = computed(() => budget.value?.name ?? 'Budget chart')
</script>

<template>
  <section class="page">
    <Breadcrumbs :fallback="FALLBACK_CRUMBS" current="Chart" />

    <header class="page__header">
      <div>
        <h1>{{ title }}</h1>
        <p class="page__subtitle">
          Positions<template v-if="groupCount !== null"> · {{ groupCount }} group{{ groupCount > 1 ? 's' : '' }}</template>
          <template v-if="budget">
            · planned {{ formatAmount(budget.total_planned_amount) }}
            · practical {{ formatAmount(budget.total_practical_amount) }}
          </template>
        </p>
      </div>
    </header>

    <!-- Keyed on the budget: the chart reads its id once, and the filter set
         is the old budget's until remounted. -->
    <RecordBrowser
      :key="budgetId"
      :source="BUDGET_POSITION_SOURCE"
      view-type="chart"
      sync-url
      search-placeholder="Search a category…"
    >
      <template #chart>
        <BudgetPositionChartView :budget-id="budgetId" @loaded="groupCount = $event" />
      </template>
    </RecordBrowser>
  </section>
</template>
