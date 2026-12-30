<script setup lang="ts">
/*
 * The warning above an account's or a budget's form: how many movements of
 * the account are wrongly categorized, as a button asking for them. Shared so
 * the two forms word and draw it alike.
 *
 * A button, not a RouterLink: the forms that show it know no route, the page
 * around them turns `open` into a navigation to the `wrongly_categorized`
 * filter of the movements.
 */
import Message from 'primevue/message'

defineProps<{
  /** The account's `uncategorized_movement_count`: the warning is the caller's to hide at 0. */
  count: number
}>()

const emit = defineEmits<{
  open: []
}>()
</script>

<template>
  <Message severity="warn" :closable="false" class="page__message">
    <button type="button" class="uncategorized-movements" @click="emit('open')">
      <i class="pi pi-exclamation-triangle" aria-hidden="true" />
      {{ count }} uncategorized {{ count === 1 ? 'movement' : 'movements' }}
    </button>
  </Message>
</template>

<style scoped>
/* A link in looks: the whole banner text leads to the movements. */
.uncategorized-movements {
  display: inline-flex;
  gap: 0.5rem;
  align-items: center;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-decoration: underline;
  cursor: pointer;
}
</style>
