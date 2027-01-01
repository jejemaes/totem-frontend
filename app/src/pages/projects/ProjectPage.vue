<script setup lang="ts">
/*
 * /project/projects/new and /project/projects/:id: the page chrome around
 * ProjectFormView, and where its events become navigation. Archive and
 * Restore are PROJECT_SOURCE's `formActions`, drawn by the RecordEditor; there
 * is no Delete, a project is never deleted.
 */
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import RecordEditor from '@/containers/RecordEditor.vue'
import type { ProjectDetail } from '@/resources/projects'
import ProjectFormView from '@/views/projects/ProjectFormView.vue'
import { PROJECT_SOURCE } from '@/views/projects/projectSource'

const route = useRoute()
const router = useRouter()

const id = computed(() => (route.params.id ? String(route.params.id) : null))
const title = ref('')

/*
 * The form STAYS open after a save: an edit needs nothing here, and a generate
 * moves to the new project's own route, where the next Save is an update.
 * `replace`, so Back skips the blank create form and lands on the list, with
 * the query string it came with.
 */
function onSaved(project: ProjectDetail, mode: 'create' | 'edit'): void {
  if (mode !== 'create') return
  void router.replace({
    name: 'project-edit',
    params: { id: String(project.id) },
    query: route.query,
  })
}

function backToList(): void {
  void router.push({ name: 'projects', query: route.query })
}
</script>

<template>
  <section class="page">
    <header class="page__header">
      <div>
        <h1>{{ title }}</h1>
      </div>
    </header>

    <RecordEditor :source="PROJECT_SOURCE">
      <ProjectFormView :id="id" @saved="onSaved" @cancel="backToList" @title="title = $event" />
    </RecordEditor>
  </section>
</template>
