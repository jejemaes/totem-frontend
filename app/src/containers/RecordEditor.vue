<script setup lang="ts">
/*
 * ONE record, whatever form draws it: what surrounds the form and is not it
 * -- the record actions beside it, their runner and banner, Delete (an action
 * like the others, `removes`), the record pager and the breadcrumbs in the
 * page's header, and "Discard your changes?" on the way out.
 *
 * The single-record counterpart of RecordBrowser. All of this lived in
 * FormView, and each form view declared its own actions: Confirm and Reset
 * were written once for a selection and again for the expense form. The
 * actions now come from the source (`formActions`), declared once and listed
 * where they belong; the form view keeps its fields, its payloads and its
 * useResourceForm, and lends its state through RECORD_EDITOR.
 *
 * Router-free like every container: the pager, the breadcrumbs and the leave
 * guard are components and a composable of their own. Leaving after a delete
 * is the page's: this emits `deleted`.
 *
 * A specific container adds an action of its own through `actions` -- one
 * whose work is a Dialog it owns (UserEditor's "Change password").
 */
import Button from 'primevue/button'
import Message from 'primevue/message'
import { computed, onMounted, provide, ref, shallowRef } from 'vue'

import { can } from '@/auth/permissions'
import { visibleButtons, type ActionEntry, type RecordAction } from '@/components/actions/actions'
import Breadcrumbs from '@/components/Breadcrumbs.vue'
import RecordPager from '@/components/form/RecordPager.vue'
import { RECORD_EDITOR, type RecordFormHandle } from '@/components/records/editorContext'
import { humanizeField, useActionRunner } from '@/composables/useActionRunner'
import { useLeaveConfirmation } from '@/composables/useLeaveConfirmation'

import { createViewSlot } from './recordBrowser'
import { afterRun, confirmsLeave, removalsLast } from './recordEditor'

const props = withDefaults(
  defineProps<{
    /** Its `formActions`: read on every render, a source is constant. */
    source?: { readonly formActions?: readonly ActionEntry<object>[] }
    /** Added after the source's: an action of a specific container. */
    actions?: readonly ActionEntry<object>[]
  }>(),
  { source: undefined, actions: () => [] },
)

const emit = defineEmits<{
  /** The record was deleted: the page leaves it. */
  deleted: []
}>()

/** The form attached -- reactive, so the buttons follow its record. */
const form = shallowRef<RecordFormHandle | null>(null)
const forms = createViewSlot<RecordFormHandle>((handle) => {
  form.value = handle
})
provide(RECORD_EDITOR, { attach: forms.attach })

/** Set before `deleted`, so the way out does not ask "Discard?". */
const leaving = ref(false)

// --------------------------------------------------------------- actions

// A refusal keyed by field lands on the form's own fields AND is named in the
// banner: the field may sit in a tab not open, and the message alone, joined
// once per field, read "Required to confirm the expense." four times.
const runner = useActionRunner(undefined, { labelOf: humanizeField })
const { running, error: actionError } = runner

const declared = computed<ActionEntry<object>[]>(() => [
  ...(props.source?.formActions ?? []),
  ...props.actions,
])

/**
 * In a computed: `can()` instantiates the store. None on a create: no record
 * yet. A Delete last, whoever declared it (`removalsLast`).
 */
const buttons = computed<RecordAction<object>[]>(() => {
  const record = form.value?.record.value
  if (!record || form.value?.isNew.value) return []
  return removalsLast(visibleButtons(declared.value, [record], can))
})

const dirty = computed(() => form.value?.dirty.value ?? false)

/** An action acts on what is STORED: never over an unsaved edit, never during a save. */
const disabled = computed(
  () => dirty.value || (form.value?.saving.value ?? false) || running.value !== null,
)

/**
 * After a run the form must show what the action stored -- unless the user
 * walked to another record meanwhile (the pager stays usable): that one was
 * not acted on. A refusal keyed by field lands on the fields, through the
 * same errors a save's 422 writes.
 */
async function run(action: RecordAction<object>): Promise<void> {
  const handle = form.value
  const record = handle?.record.value
  if (!handle || !record || disabled.value) return
  const outcome = await runner.execute(action, [record])
  if (handle.record.value !== record) return
  if (outcome.status === 'failed') {
    handle.setFieldErrors(runner.fieldErrors.value)
    return
  }
  if (outcome.status !== 'done') return
  handle.setFieldErrors({})
  const next = afterRun(action, outcome.result)
  if (next === 'leave') {
    leaving.value = true
    emit('deleted')
  } else if (next === 'replace') {
    handle.replace(outcome.result as Readonly<Record<string, unknown>>)
  } else if (next === 'reload') {
    void handle.reload()
  }
}

// ------------------------------------------------------------ page chrome

useLeaveConfirmation(() =>
  confirmsLeave({
    dirty: dirty.value,
    leaving: leaving.value,
    isNew: form.value?.isNew.value ?? false,
    saved: form.value?.saved.value ?? null,
  }),
)

/**
 * Where the pager and the breadcrumbs go: the page's own header, on the
 * title's line -- they move between records, they are not part of the one
 * edited. Looked up once mounted, when the page is in the document; only one
 * page is mounted at a time. No header means no buttons, never a warning.
 */
const pageHeader = shallowRef<HTMLElement | null>(null)
onMounted(() => {
  pageHeader.value = document.querySelector('.page .page__header')
})
</script>

<template>
  <!-- Drawn only when the form was opened from a list: see RecordPager and
       components/breadcrumbs.ts. Never on a create. The breadcrumbs are
       teleported last, but lifted onto a row of their own ABOVE the title by
       CSS. -->
  <Teleport v-if="pageHeader && form && !form.isNew.value" :to="pageHeader">
    <RecordPager />
    <Breadcrumbs class="record-editor__crumbs" :current="form.title.value" />
  </Teleport>

  <!-- Closable: the form under it is untouched. -->
  <Message
    v-if="actionError"
    severity="error"
    closable
    class="page__message"
    @close="actionError = null"
  >
    {{ actionError }}
  </Message>

  <div class="record-editor">
    <!-- A wrapper of its own: the form view has several roots (its banners,
         its card), which must not each take a cell of the grid. -->
    <div class="record-editor__form">
      <slot />
    </div>

    <!-- After the form in the DOM, so the fields come first to the keyboard
         and a screen reader. -->
    <aside v-if="buttons.length" class="record-editor__actions" aria-label="Actions">
      <Button
        v-for="action in buttons"
        :key="action.key"
        :label="action.label"
        :icon="action.icon"
        :severity="action.severity ?? 'secondary'"
        :outlined="!action.severity"
        :loading="running === action.key"
        :disabled="disabled"
        @click="run(action)"
      />
      <small v-if="dirty" class="record-editor__hint">Save your changes first.</small>
    </aside>
  </div>
</template>

<style scoped>
/* A row of its own above the title in the page's (wrapping, flex) header:
   `order` lifts it first, whatever the teleport's append put it last. */
.page__header > .record-editor__crumbs {
  order: -1;
  flex: 0 0 100%;
  margin-bottom: -0.25rem;
}

/*
 * The form spans 80 % of the page, its actions 20 %. The column is reserved
 * even when it holds no button, so every form has the same width and walking
 * the pager never makes the card jump when an action appears.
 */
.record-editor {
  display: grid;
  grid-template-columns: minmax(0, 4fr) minmax(0, 1fr);
  align-items: start;
  gap: 1rem;
}

.record-editor__form {
  display: grid;
  gap: 1rem;
  min-width: 0;
}

.record-editor__actions {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.record-editor__hint {
  color: var(--app-muted);
}

/* Too narrow for 20 % to hold a label: one column, the actions as a row under
   the form. 75rem of VIEWPORT, the sidebar included: below it the column falls
   under ~11rem, where "Change password" and its icon wrap. */
@media (max-width: 75rem) {
  .record-editor {
    grid-template-columns: minmax(0, 1fr);
  }

  .record-editor__actions {
    flex-direction: row;
    flex-wrap: wrap;
  }
}
</style>
