<script setup lang="ts">
/*
 * An amount of money on a card, formatted as the list's MonetaryCell formats
 * it -- a value must read the same in a row and on a card: the symbol of the
 * currency named by the record's `options.currencyField` key, else the
 * deployment's default (see monetaryCurrency). The key must be in `?fields=`:
 * list it in the <Field>'s `fields`.
 */
import { storeToRefs } from 'pinia'
import { computed } from 'vue'

import { useSystemStore } from '@/auth/systemStore'
import { formatMonetary, monetaryCurrency } from '@/resources/currencies'

import { EMPTY_FIELD } from './cardFields'
import type { CardFieldProps } from './types'

const props = defineProps<CardFieldProps>()

const { defaultCurrency } = storeToRefs(useSystemStore())

const text = computed(() => {
  const code = monetaryCurrency(props.options?.currencyField, props.record, defaultCurrency.value)
  return formatMonetary(props.value, code) ?? EMPTY_FIELD
})
</script>

<template>
  <span class="monetary-card-field">{{ text }}</span>
</template>

<style scoped>
.monetary-card-field {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
</style>
