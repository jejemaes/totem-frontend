<script setup lang="ts">
/*
 * /accounting/accounts/:accountId/movements/new and .../movements/:id: the page
 * chrome around AccountMovementFormView, and where its events become
 * navigation -- always back to THIS account's movements.
 */
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import type { RecordAction } from '@/components/actions/actions'
import { crumbState, type Crumb } from '@/components/breadcrumbs'
import RecordEditor from '@/containers/RecordEditor.vue'
import type { AccountMovementDetail } from '@/resources/accountMovements'
import type { ExpenseRef } from '@/resources/expenses'
import AccountMovementFormView from '@/views/accounting/AccountMovementFormView.vue'
import { accountMovementSource } from '@/views/accounting/accountMovementSource'

const route = useRoute()
const router = useRouter()

const accountId = computed(() => String(route.params.accountId))
const id = computed(() => (route.params.id ? String(route.params.id) : null))

/** The form's Delete, of a movement of THIS account. */
const source = computed(() => accountMovementSource(accountId.value))
const listRoute = computed(() => ({
  name: 'accounting-account-movements',
  params: { accountId: accountId.value },
  query: route.query,
}))
const title = ref('')

/*
 * The form STAYS open after a save: an edit needs nothing here, and a create
 * moves to the new record's own route, where the next Save is an update.
 * `replace`, so Back skips the blank create form and lands on the list, with
 * the query string it came with.
 */
function onSaved(movement: AccountMovementDetail, mode: 'create' | 'edit'): void {
  if (mode !== 'create') return
  void router.replace({
    name: 'accounting-account-movement-edit',
    params: { accountId: accountId.value, id: String(movement.id) },
    query: route.query,
  })
}

/**
 * The trail handed to the expense opened from this form: this account's
 * movements -- with the query they came with -- then this movement.
 */
function crumbs(): Crumb[] {
  return [
    { label: 'Movements', to: router.resolve(listRoute.value).fullPath },
    { label: title.value || 'Movement', to: route.fullPath },
  ]
}

/** The query string is NOT carried: the expense form has no use for the list's. */
function openExpense(expense: ExpenseRef): void {
  void router.push({
    name: 'accounting-expense-edit',
    params: { id: expense.id },
    state: crumbState(crumbs()),
  })
}

/**
 * Beside the form, after the source's: a NAVIGATION, so the page's to
 * declare -- the view that used to only emit it knows no route. On a movement
 * an expense booked only.
 */
const ACTIONS: RecordAction<AccountMovementDetail>[] = [
  {
    key: 'open-expense',
    label: 'View expense',
    icon: 'pi pi-receipt',
    permission: 'totem.expense.update',
    condition: (movement) => movement.origin_type === 'expense' && movement.expense !== null,
    run: ([movement]) => {
      if (movement.expense) openExpense(movement.expense)
    },
  },
]

function backToList(): void {
  void router.push(listRoute.value)
}
</script>

<template>
  <section class="page">
    <header class="page__header">
      <div>
        <h1>{{ title }}</h1>
      </div>
    </header>

    <RecordEditor :source="source" :actions="ACTIONS" @deleted="backToList">
      <AccountMovementFormView
        :id="id"
        :account-id="accountId"
        @saved="onSaved"
        @cancel="backToList"
        @title="title = $event"
      />
    </RecordEditor>
  </section>
</template>
