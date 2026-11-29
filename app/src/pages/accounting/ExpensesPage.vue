<script setup lang="ts">
/*
 * /accounting/expenses: the page chrome around ExpenseListView, and the ONE
 * place that knows what opening a row means here: a route push. The view
 * itself has no router.
 */
import Button from 'primevue/button'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { can } from '@/auth/permissions'
import ExpenseListView from '@/views/accounting/ExpenseListView.vue'

const route = useRoute()
const router = useRouter()

/** A computed, not a bare `can()` call: `can()` instantiates the store each time. */
const canCreate = computed(() => can('totem.expense.create'))

/** `null` until the first response: no count flashing before it is known. */
const total = ref<number | null>(null)

function openRecord(id: string): void {
  // route.query carried along, so Back from the form lands on the same page,
  // sort and filters.
  void router.push({ name: 'accounting-expense-edit', params: { id }, query: route.query })
}
</script>

<template>
  <section class="page">
    <header class="page__header">
      <div>
        <h1>Expenses</h1>
        <p class="page__subtitle">
          <template v-if="total !== null">{{ total }} expense{{ total > 1 ? 's' : '' }}</template>
        </p>
      </div>

      <RouterLink v-if="canCreate" :to="{ name: 'accounting-expense-create', query: route.query }">
        <Button label="New" icon="pi pi-plus" />
      </RouterLink>
    </header>

    <ExpenseListView sync-url @open="openRecord" @loaded="total = $event" />
  </section>
</template>
