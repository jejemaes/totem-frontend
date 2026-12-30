<script setup lang="ts">
/*
 * /accounting/expenses/new and /accounting/expenses/:id: the page chrome around
 * ExpenseFormView, and where its events become navigation.
 *
 * The actions beside the form -- Confirm, Reset to draft, Delete -- are the
 * RecordEditor's, from EXPENSE_SOURCE's `formActions`: declared once for the
 * list's selection and this form alike.
 */
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import RecordEditor from '@/containers/RecordEditor.vue'
import type { ExpenseDetail } from '@/resources/expenses'
import { EXPENSE_SOURCE } from '@/views/accounting/expenseSource'
import ExpenseFormView from '@/views/accounting/ExpenseFormView.vue'

const route = useRoute()
const router = useRouter()

const id = computed(() => (route.params.id ? String(route.params.id) : null))
const title = ref('')

/*
 * The form STAYS open after a save: an edit needs nothing here, and a create
 * moves to the new record's own route, where the next Save is an update.
 * `replace`, so Back skips the blank create form and lands on the list, with
 * the query string it came with.
 */
function onSaved(expense: ExpenseDetail, mode: 'create' | 'edit'): void {
  if (mode !== 'create') return
  void router.replace({
    name: 'accounting-expense-edit',
    params: { id: String(expense.id) },
    query: route.query,
  })
}

function backToList(): void {
  void router.push({ name: 'accounting-expenses', query: route.query })
}
</script>

<template>
  <section class="page">
    <header class="page__header">
      <div>
        <h1>{{ title }}</h1>
      </div>
    </header>

    <RecordEditor :source="EXPENSE_SOURCE" @deleted="backToList">
      <ExpenseFormView :id="id" @saved="onSaved" @cancel="backToList" @title="title = $event" />
    </RecordEditor>
  </section>
</template>
