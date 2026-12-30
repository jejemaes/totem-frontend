<script setup lang="ts">
/*
 * /accounting/accounts: the page chrome around AccountListView, and the ONE
 * place that knows what opening a row -- or its movements -- means here: a
 * route push. The view itself has no router.
 *
 * The filter bar is RecordBrowser's, above the view, over ACCOUNT_SOURCE.
 */
import Button from 'primevue/button'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { can } from '@/auth/permissions'
import { crumbState } from '@/components/breadcrumbs'
import RecordBrowser from '@/containers/RecordBrowser.vue'
import AccountListView from '@/views/accounting/AccountListView.vue'
import { ACCOUNT_SOURCE } from '@/views/accounting/accountSource'

const route = useRoute()
const router = useRouter()

/** A computed, not a bare `can()` call: `can()` instantiates the store each time. */
const canCreate = computed(() => can('totem.account.create'))

/** `null` until the first response: no count flashing before it is known. */
const total = ref<number | null>(null)

function openRecord(id: string): void {
  // route.query carried along, so Back from the form lands on the same page,
  // sort and filters.
  void router.push({ name: 'accounting-account-edit', params: { id }, query: route.query })
}

/**
 * The query string is NOT carried here, unlike openRecord: the movements list
 * syncs its own page, sort and filters into the URL, and would read this
 * list's `?search=` as a search on movements. It travels in the trail instead,
 * inside `fullPath`, so the crumb lands back on this very page.
 */
function openMovements(accountId: string): void {
  void router.push({
    name: 'accounting-account-movements',
    params: { accountId },
    state: crumbState([{ label: 'Accounts', to: route.fullPath }]),
  })
}
</script>

<template>
  <section class="page">
    <header class="page__header">
      <div>
        <h1>Accounts</h1>
        <p class="page__subtitle">
          <template v-if="total !== null">{{ total }} account{{ total > 1 ? 's' : '' }}</template>
        </p>
      </div>

      <RouterLink v-if="canCreate" :to="{ name: 'accounting-account-create', query: route.query }">
        <Button label="New" icon="pi pi-plus" />
      </RouterLink>
    </header>

    <RecordBrowser
      :source="ACCOUNT_SOURCE"
      view-type="list"
      sync-url
      search-placeholder="Search a code or a name…"
    >
      <template #list>
        <AccountListView @open="openRecord" @movements="openMovements" @loaded="total = $event" />
      </template>
    </RecordBrowser>
  </section>
</template>
