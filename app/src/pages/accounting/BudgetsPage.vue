<script setup lang="ts">
/*
 * /accounting/budgets: the page chrome around BudgetListView, and the ONE place
 * that knows what opening a row -- or its chart -- means here: a route push.
 *
 * The filter bar is RecordBrowser's, above the view, over BUDGET_SOURCE.
 */
import Button from 'primevue/button'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { can } from '@/auth/permissions'
import { crumbState } from '@/components/breadcrumbs'
import RecordBrowser from '@/containers/RecordBrowser.vue'
import BudgetListView from '@/views/accounting/BudgetListView.vue'
import { BUDGET_SOURCE } from '@/views/accounting/budgetSource'

const route = useRoute()
const router = useRouter()

/** A computed, not a bare `can()` call: `can()` instantiates the store each time. */
const canCreate = computed(() => can('totem.budget.create'))

/** `null` until the first response: no count flashing before it is known. */
const total = ref<number | null>(null)

function openRecord(id: string): void {
  // route.query carried along, so Back from the form lands on the same page,
  // sort and filters.
  void router.push({ name: 'accounting-budget-edit', params: { id }, query: route.query })
}

function openChart(id: string): void {
  // The query is NOT carried: this list's `?name=` filter would be read by the
  // chart page as a filter on the positions' name. It travels in the trail
  // instead, inside `fullPath`, so the crumb lands back on this very page.
  void router.push({
    name: 'accounting-budget-chart',
    params: { id },
    state: crumbState([{ label: 'Budgets', to: route.fullPath }]),
  })
}
</script>

<template>
  <section class="page">
    <header class="page__header">
      <div>
        <h1>Budgets</h1>
        <p class="page__subtitle">
          <template v-if="total !== null">{{ total }} budget{{ total > 1 ? 's' : '' }}</template>
        </p>
      </div>

      <RouterLink v-if="canCreate" :to="{ name: 'accounting-budget-create', query: route.query }">
        <Button label="New" icon="pi pi-plus" />
      </RouterLink>
    </header>

    <RecordBrowser
      :source="BUDGET_SOURCE"
      view-type="list"
      sync-url
      search-placeholder="Search a budget name…"
    >
      <template #list>
        <BudgetListView @open="openRecord" @chart="openChart" @loaded="total = $event" />
      </template>
    </RecordBrowser>
  </section>
</template>
