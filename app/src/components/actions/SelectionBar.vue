<script setup lang="ts">
/*
 * What a container (RecordBrowser) shows IN PLACE OF its filter bar while
 * records are selected in the view it mounts: a counter, whose cross clears
 * the selection, a "Select all N" taking every record of the list -- the whole
 * query, not the pages seen -- and a cog opening the source's selection
 * actions.
 *
 * In place of, and not beside: with a selection on screen, a filter change
 * would leave selected records the user can no longer see, and an action would
 * then run on records the screen does not show. Hiding the filters while
 * something is selected keeps what is acted on and what is shown the same.
 *
 * Props in, events out: the selection belongs to the container, and so does
 * the cog's popup <Menu>, kept outside the bar -- the bar used to sit in a
 * DataTable's `#header`, which PrimeVue REMOUNTS on every table render (see
 * ColumnMenu), and a Menu living here closed under the user's click.
 */
import Button from 'primevue/button'
import { computed } from 'vue'

import { selectAllOffer, selectionLabel, type SelectionState } from './selectionBar'

const props = defineProps<{
  selection: SelectionState
  /** The list's count: what "all" means. */
  total: number
  /** Draw the cog: at least one action the user may run. */
  actions: boolean
  /** An action is running: the cog spins. */
  busy: boolean
}>()

const emit = defineEmits<{
  clear: []
  'select-all': []
  menu: [event: Event]
}>()

const label = computed(() => selectionLabel(props.selection, props.total))
const offer = computed(() => selectAllOffer(props.selection, props.total))
</script>

<template>
  <div class="selection-bar">
    <Button
      type="button"
      :label="label"
      icon="pi pi-times"
      icon-pos="right"
      severity="secondary"
      outlined
      :aria-label="`${label} — clear the selection`"
      @click="emit('clear')"
    />
    <Button
      v-if="offer !== null"
      type="button"
      :label="`Select all ${offer}`"
      severity="secondary"
      text
      @click="emit('select-all')"
    />
    <Button
      v-if="actions"
      type="button"
      label="Actions"
      icon="pi pi-cog"
      severity="secondary"
      outlined
      aria-haspopup="true"
      :loading="busy"
      @click="emit('menu', $event)"
    />
  </div>
</template>

<style scoped>
.selection-bar {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  /* The height of the filter bar it replaces -- a search input -- so the
     table or the grid below does not jump when the first box is ticked. */
  min-height: 2.5rem;
}
</style>
