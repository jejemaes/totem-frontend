<script setup lang="ts">
/*
 * A selection column as a coloured badge: the label from `options.choices`,
 * the colour from `options.badges`. Replaces the `<Tag>` slot each list used
 * to write by hand, with its own label and severity helpers beside it.
 */
import Tag from 'primevue/tag'
import { computed } from 'vue'

import { EMPTY_CELL, badgeSeverity, selectionLabel } from './cells'
import type { CellProps } from './types'

const props = defineProps<CellProps>()

const text = computed(() => selectionLabel(props.value, props.options?.choices) ?? EMPTY_CELL)
const severity = computed(() => badgeSeverity(props.value, props.options?.badges))
</script>

<template>
  <Tag :value="text" :severity="severity" />
</template>
