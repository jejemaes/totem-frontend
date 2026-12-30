<script setup lang="ts">
/*
 * /website/pages: the page chrome around WebsitePageListView, and the ONE place
 * that knows what opening a row means here -- a route push. The view itself has
 * no router, which is what lets it open in a Dialog elsewhere.
 *
 * The filter bar is RecordBrowser's, above the view, over WEBSITE_PAGE_SOURCE.
 */
import Button from 'primevue/button'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { can } from '@/auth/permissions'
import RecordBrowser from '@/containers/RecordBrowser.vue'
import WebsitePageListView from '@/views/website/WebsitePageListView.vue'
import { WEBSITE_PAGE_SOURCE } from '@/views/website/websitePageSource'

const route = useRoute()
const router = useRouter()

/** A computed, not a bare `can()` call: `can()` instantiates the store each time. */
const canCreate = computed(() => can('totem.websitepage.create'))

/** `null` until the first response: no count flashing before it is known. */
const total = ref<number | null>(null)

function openRecord(id: string): void {
  // route.query carried along, so Back from the form lands on the same page,
  // sort and filters.
  void router.push({ name: 'website-page-edit', params: { id }, query: route.query })
}
</script>

<template>
  <section class="page">
    <header class="page__header">
      <div>
        <h1>Website pages</h1>
        <p class="page__subtitle">
          <template v-if="total !== null">{{ total }} page{{ total > 1 ? 's' : '' }}</template>
        </p>
      </div>

      <RouterLink v-if="canCreate" :to="{ name: 'website-page-create', query: route.query }">
        <Button label="New" icon="pi pi-plus" />
      </RouterLink>
    </header>

    <RecordBrowser
      :source="WEBSITE_PAGE_SOURCE"
      view-type="list"
      sync-url
      search-placeholder="Search a page title or slug…"
    >
      <template #list>
        <WebsitePageListView @open="openRecord" @loaded="total = $event" />
      </template>
    </RecordBrowser>
  </section>
</template>
