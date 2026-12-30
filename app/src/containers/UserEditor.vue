<script setup lang="ts">
/*
 * A user's editor: RecordEditor, plus "Change password" -- an action whose
 * work is a Dialog, so not data in userSource.ts. The Dialog lives HERE, with
 * its success banner: UserFormView no longer declares the action nor emits
 * `change-password`, and UserPage no longer frames a Dialog of its own.
 *
 * The run waits on the Dialog, as the documents' Move does: settled by the
 * password view's `saved`, rejected with ActionCancelled on Cancel, Escape or
 * the cross -- the runner then skips it, with no banner.
 *
 * `totem.user.password`, NOT `totem.user.update`: that is the scope the
 * backend checks, and a role can hold the second without the first -- such a
 * user would get a button that only ever answers 403. Absent on a create by
 * construction: the editor offers no action without a stored record.
 */
import Dialog from 'primevue/dialog'
import Message from 'primevue/message'
import { ref, shallowRef } from 'vue'

import { ActionCancelled, type RecordAction } from '@/components/actions/actions'
import type { UserDetail } from '@/resources/users'
import UserPasswordView from '@/views/settings/UserPasswordView.vue'
import { USER_SOURCE } from '@/views/settings/userSource'

import RecordEditor from './RecordEditor.vue'

const emit = defineEmits<{
  deleted: []
}>()

/** Whose password the open Dialog sets -- `null` while it is closed. */
const passwordFor = shallowRef<UserDetail | null>(null)
const passwordVisible = ref(false)
/** Remounts the password view per open: a cancelled attempt never pre-fills the next. */
const passwordKey = ref(0)
const passwordTitle = ref('Set password')
/** Whose password was just changed: the banner names nobody else. */
const changed = ref(false)

/** The run waiting on the Dialog: settled by its save, or by its closing. */
let pending: { resolve: () => void; reject: (reason: unknown) => void } | null = null

function openPassword(user: UserDetail): Promise<void> {
  changed.value = false
  passwordFor.value = user
  passwordKey.value += 1
  passwordVisible.value = true
  return new Promise((resolve, reject) => {
    pending = { resolve, reject }
  })
}

function onPasswordChanged(): void {
  pending?.resolve()
  pending = null
  changed.value = true
  passwordVisible.value = false
}

/** Cancel, Escape, the cross: the run is skipped, no banner. */
function onHidden(): void {
  pending?.reject(new ActionCancelled())
  pending = null
}

/** No `reload`: a password is not a field of the user, the form shows nothing new. */
const ACTIONS: RecordAction<UserDetail>[] = [
  {
    key: 'change-password',
    label: 'Change password',
    icon: 'pi pi-key',
    permission: 'totem.user.password',
    run: ([user]) => openPassword(user),
  },
]
</script>

<template>
  <Message
    v-if="changed"
    severity="success"
    closable
    class="page__message"
    @close="changed = false"
  >
    Password changed.
  </Message>

  <RecordEditor :source="USER_SOURCE" :actions="ACTIONS" @deleted="emit('deleted')">
    <slot />
  </RecordEditor>

  <Dialog
    v-model:visible="passwordVisible"
    modal
    :header="passwordTitle"
    :style="{ width: '32rem' }"
    @hide="onHidden"
  >
    <UserPasswordView
      v-if="passwordFor"
      :key="passwordKey"
      :user-id="String(passwordFor.id)"
      @saved="onPasswordChanged"
      @cancel="passwordVisible = false"
      @title="passwordTitle = $event"
    />
  </Dialog>
</template>
