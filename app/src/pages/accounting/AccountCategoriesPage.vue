<script setup lang="ts">
/*
 * /accounting/categories: the page chrome around AccountCategoryListView, and
 * the ONE place that knows what opening a row means here -- a route push.
 *
 * The filter bar is RecordBrowser's, above the view, over ACCOUNT_CATEGORY_SOURCE.
 */
import Button from 'primevue/button'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { can } from '@/auth/permissions'
import RecordBrowser from '@/containers/RecordBrowser.vue'
import AccountCategoryListView from '@/views/accounting/AccountCategoryListView.vue'
import { ACCOUNT_CATEGORY_SOURCE } from '@/views/accounting/accountCategorySource'

const route = useRoute()
const router = useRouter()

/** A computed, not a bare `can()` call: `can()` instantiates the store each time. */
const canCreate = computed(() => can('totem.accountcategory.create'))

/** `null` until the first response: no count flashing before it is known. */
const total = ref<number | null>(null)

function openRecord(id: string): void {
  // route.query carried along, so Back from the form lands on the same page,
  // sort and filters.
  void router.push({ name: 'accounting-category-edit', params: { id }, query: route.query })
}
</script>

<template>
  <section class="page">
    <header class="page__header">
      <div>
        <h1>Accounting categories</h1>
        <p class="page__subtitle">
          <template v-if="total !== null">
            {{ total }} categor{{ total > 1 ? 'ies' : 'y' }}
          </template>
        </p>
      </div>

      <RouterLink
        v-if="canCreate"
        :to="{ name: 'accounting-category-create', query: route.query }"
      >
        <Button label="New" icon="pi pi-plus" />
      </RouterLink>
    </header>

    <RecordBrowser
      :source="ACCOUNT_CATEGORY_SOURCE"
      view-type="list"
      sync-url
      search-placeholder="Search a category name…"
    >
      <template #list>
        <AccountCategoryListView @open="openRecord" @loaded="total = $event" />
      </template>
    </RecordBrowser>
  </section>
</template>
