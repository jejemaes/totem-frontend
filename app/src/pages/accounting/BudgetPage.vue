<script setup lang="ts">
/*
 * /accounting/budgets/new and /accounting/budgets/:id: the page chrome around
 * BudgetFormView, and where its events become navigation.
 */
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { canAll } from '@/auth/permissions'
import type { RecordAction } from '@/components/actions/actions'
import { crumbState, type Crumb } from '@/components/breadcrumbs'
import RecordEditor from '@/containers/RecordEditor.vue'
import type { BudgetDetail } from '@/resources/budgets'
import BudgetFormView from '@/views/accounting/BudgetFormView.vue'
import { BUDGET_SOURCE } from '@/views/accounting/budgetSource'

const route = useRoute()
const router = useRouter()

const id = computed(() => (route.params.id ? String(route.params.id) : null))
const listRoute = computed(() => ({ name: 'accounting-budgets', query: route.query }))
const title = ref('')

/**
 * The trail handed to a page opened from this form: the list it was opened
 * from -- with the query it came with -- then this record.
 */
function crumbs(): Crumb[] {
  return [
    { label: 'Budgets', to: router.resolve(listRoute.value).fullPath },
    { label: title.value || 'Budget', to: route.fullPath },
  ]
}

/*
 * The form STAYS open after a save: an edit needs nothing here, and a create
 * moves to the new record's own route, where the next Save is an update.
 * `replace`, so Back skips the blank create form and lands on the list, with
 * the query string it came with.
 */
function onSaved(budget: BudgetDetail, mode: 'create' | 'edit'): void {
  if (mode !== 'create') return
  void router.replace({
    name: 'accounting-budget-edit',
    params: { id: String(budget.id) },
    query: route.query,
  })
}

/**
 * The movements behind one practical amount: the account's list, filtered on
 * the category through the query string -- the movements list reads its
 * filters from there, so the link is also what Back and F5 restore.
 */
function openMovements(accountId: string, categoryId: string): void {
  void router.push({
    name: 'accounting-account-movements',
    params: { accountId },
    query: { category: categoryId },
    state: crumbState(crumbs()),
  })
}

/**
 * The warning above the form: the account's movements this budget cannot file,
 * through the movements list's `wrongly_categorized_budget` filter -- the one
 * whose rule is the budget's count -- in the query string, so it shows in the
 * filter bar and can be cleared there.
 */
function openUncategorized(accountId: string): void {
  if (!id.value) return
  void router.push({
    name: 'accounting-account-movements',
    params: { accountId },
    query: { wrongly_categorized_budget: id.value },
    state: crumbState(crumbs()),
  })
}

function openChart(id: string): void {
  // The query is NOT carried, as from BudgetsPage: the list's `?name=` filter
  // would be read by the chart page as a filter on the positions' name. The
  // trail leads back here, not to the list.
  void router.push({ name: 'accounting-budget-chart', params: { id }, state: crumbState(crumbs()) })
}

/**
 * The project that generated the budget, where its name and activity are
 * edited. As from AccountPage: the query is NOT carried, the trail leads here.
 */
function openProject(projectId: string): void {
  void router.push({
    name: 'project-edit',
    params: { id: projectId },
    state: crumbState(crumbs()),
  })
}

/**
 * Both scopes, as the project form's route requires: see AccountPage. Checked
 * in `condition`, since `permission` names one scope.
 */
const canOpenProject = computed(() => canAll(['totem.project.read', 'totem.project.update']))

function backToList(): void {
  void router.push(listRoute.value)
}

/**
 * Beside the form, after the source's: a NAVIGATION, so the page's to
 * declare -- the view that used to only emit it knows no route.
 */
const ACTIONS: RecordAction<BudgetDetail>[] = [
  {
    key: 'chart',
    label: 'Chart',
    icon: 'pi pi-chart-bar',
    permission: 'totem.budget.read',
    run: ([budget]) => openChart(budget.id),
  },
  {
    key: 'project',
    label: 'View Project',
    icon: 'pi pi-briefcase',
    permission: 'totem.project.read',
    // The STORED record: a budget is linked to its project for good.
    condition: (budget) => budget.project != null && canOpenProject.value,
    run: ([budget]) => {
      if (budget.project) openProject(budget.project.id)
    },
  },
]
</script>

<template>
  <section class="page">
    <header class="page__header">
      <div>
        <h1>{{ title }}</h1>
      </div>
    </header>

    <RecordEditor :source="BUDGET_SOURCE" :actions="ACTIONS" @deleted="backToList">
      <BudgetFormView
        :id="id"
        @saved="onSaved"
        @cancel="backToList"
        @title="title = $event"
        @movements="openMovements"
        @uncategorized="openUncategorized"
      />
    </RecordEditor>
  </section>
</template>
