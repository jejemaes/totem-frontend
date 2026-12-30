<script setup lang="ts">
/*
 * /settings/users/new and /settings/users/:id: the page chrome around
 * UserFormView, and where its events become navigation. Kept out of the view on
 * purpose -- "back to the list, with its query string" means nothing inside a
 * Dialog.
 *
 * The password of the user being edited -- another endpoint under another
 * scope, so not a field of the user form -- is UserEditor's: its "Change
 * password" action, beside the form, and the Dialog it opens.
 */
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import type { UserDetail } from '@/resources/users'
import UserEditor from '@/containers/UserEditor.vue'
import UserFormView from '@/views/settings/UserFormView.vue'

const route = useRoute()
const router = useRouter()

const id = computed(() => (route.params.id ? String(route.params.id) : null))
const listRoute = computed(() => ({ name: 'settings-users', query: route.query }))
const title = ref('')

/*
 * The form STAYS open after a save: an edit needs nothing here, and a create
 * moves to the new record's own route, where the next Save is an update.
 * `replace`, so Back skips the blank create form and lands on the list, with
 * the query string it came with.
 */
function onSaved(user: UserDetail, mode: 'create' | 'edit'): void {
  if (mode !== 'create') return
  void router.replace({
    name: 'settings-user-edit',
    params: { id: String(user.id) },
    query: route.query,
  })
}

function backToList(): void {
  void router.push(listRoute.value)
}
</script>

<template>
  <section class="page">
    <header class="page__header">
      <div>
        <h1>{{ title }}</h1>
        <p class="page__subtitle">
          <template v-if="id === null">
            Roles can be granted right away: permissions are the union of them.
          </template>
          <template v-else>The account status is not editable here.</template>
        </p>
      </div>
    </header>

    <!-- Keyed on the record: vue-router reuses this page when only `:id`
         changes, and the "Password changed." banner speaks of the previous user. -->
    <UserEditor :key="id ?? 'new'">
      <UserFormView :id="id" @saved="onSaved" @cancel="backToList" @title="title = $event" />
    </UserEditor>
  </section>
</template>
