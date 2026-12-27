<script setup lang="ts">
/*
 * What a list, a card grid or a table draws when it has no row: an icon and
 * one sentence. Fourteen list views and two card views each carried their own
 * copy of this block -- and of its CSS, in two styles that had drifted apart.
 *
 * The sentence comes from emptyMessage (emptyState.ts). The default slot
 * replaces it, for a screen whose wording does not fit the three cases.
 */
import { computed } from 'vue'

import { emptyMessage } from './emptyState'

const props = defineProps<{
  /** A PrimeIcons class, `pi pi-tags`. */
  icon: string
  /** The record, singular and lowercase: `expense`, `menu item`. */
  noun?: string
  /** The search box's text. */
  search?: string | null
  /** Some filter other than the search is on: `activeFilters.length > 0`. */
  filtered?: boolean
  /** Overrides the "no record at all" sentence. */
  none?: string
}>()

const message = computed(() =>
  emptyMessage({
    noun: props.noun ?? 'record',
    search: props.search,
    filtered: props.filtered,
    none: props.none,
  }),
)
</script>

<template>
  <div class="empty-state">
    <i :class="icon" aria-hidden="true" />
    <slot>
      <p>{{ message }}</p>
    </slot>
  </div>
</template>

<style scoped>
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  padding: 2.5rem 1rem;
  color: var(--app-muted);
}

.empty-state i {
  font-size: 2rem;
  opacity: 0.5;
}

/* Slotted paragraphs too: scoped styles reach a slot's root elements only
   through :slotted(). */
.empty-state p,
.empty-state :slotted(p) {
  margin: 0;
}
</style>
