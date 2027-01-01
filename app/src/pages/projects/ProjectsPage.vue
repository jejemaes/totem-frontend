<script setup lang="ts">
/*
 * /project/projects: the page chrome around ProjectCardView or ProjectListView,
 * and the ONE place that knows what opening a record means here -- a route
 * push.
 *
 * Cards or list is `?view_type=`, owned HERE, as on UsersPage -- cards first,
 * so they are what the menu opens. The menu's link also carries
 * `?active=true`: the archived projects are one click away in the bar, and a
 * link or Back that cleared the filter is left alone (see projectSource.ts).
 */
import Button from 'primevue/button'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { can } from '@/auth/permissions'
import ViewSwitcher from '@/components/ViewSwitcher.vue'
import type { ViewType } from '@/components/viewSwitcher'
import { useViewType } from '@/composables/useViewType'
import RecordBrowser from '@/containers/RecordBrowser.vue'
import ProjectCardView from '@/views/projects/ProjectCardView.vue'
import ProjectListView from '@/views/projects/ProjectListView.vue'
import { PROJECT_SOURCE } from '@/views/projects/projectSource'

const route = useRoute()
const router = useRouter()

/** A computed, not a bare `can()` call: `can()` instantiates the store each time. */
const canCreate = computed(() => can('totem.project.create'))

/** `null` until the first response: no count flashing before it is known. */
const total = ref<number | null>(null)

/** The views this page has, in the switcher's order: the first is the default. */
const VIEWS: readonly ViewType[] = ['card', 'list']

/** A switch keeps the filters and goes back to page 1: see viewTypeQuery. */
const { viewType, setViewType } = useViewType(VIEWS)

function openRecord(id: string): void {
  // route.query carried along, so Back from the form lands on the same page,
  // sort and filters.
  void router.push({ name: 'project-edit', params: { id }, query: route.query })
}
</script>

<template>
  <section class="page">
    <header class="page__header">
      <div>
        <h1>Projects</h1>
        <p class="page__subtitle">
          <template v-if="total !== null">{{ total }} project{{ total > 1 ? 's' : '' }}</template>
        </p>
      </div>

      <div class="projects__actions">
        <ViewSwitcher :model-value="viewType" :views="VIEWS" @update:model-value="setViewType" />

        <RouterLink v-if="canCreate" :to="{ name: 'project-create', query: route.query }">
          <Button label="New" icon="pi pi-plus" />
        </RouterLink>
      </div>
    </header>

    <!-- One slot at a time, the one `view-type` names: only the mounted view
         writes the query string. -->
    <RecordBrowser
      :source="PROJECT_SOURCE"
      :view-type="viewType"
      sync-url
      search-placeholder="Search a code or a name…"
    >
      <template #card><ProjectCardView @open="openRecord" @loaded="total = $event" /></template>
      <template #list><ProjectListView @open="openRecord" @loaded="total = $event" /></template>
    </RecordBrowser>
  </section>
</template>

<style scoped>
.projects__actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
</style>
