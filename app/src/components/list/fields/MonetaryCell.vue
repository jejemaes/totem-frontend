<script setup lang="ts">
/*
 * An amount of money, with the symbol of the currency named by the row's
 * `options.currencyField` key -- each row may be in another currency. Formatted
 * by `@/resources/currencies`, like the form's MonetaryField. The column asks
 * for that key in `?fields=` itself: see list/Field.vue. Without it, the
 * amount is in the deployment's default currency (see monetaryCurrency).
 * `options.colorSign` paints it by its side.
 */
import { storeToRefs } from 'pinia'
import { computed } from 'vue'

import { useSystemStore } from '@/auth/systemStore'
import { formatMonetary, monetaryCurrency } from '@/resources/currencies'

import { EMPTY_CELL, numberSign } from './cells'
import type { CellProps } from './types'

const props = defineProps<CellProps>()

const { defaultCurrency } = storeToRefs(useSystemStore())

const text = computed(() => {
  const code = monetaryCurrency(props.options?.currencyField, props.row, defaultCurrency.value)
  return formatMonetary(props.value, code) ?? EMPTY_CELL
})

const sign = computed(() => (props.options?.colorSign ? numberSign(props.value) : null))
</script>

<template>
  <div class="number-cell" :class="sign && `number-cell--${sign}`">{{ text }}</div>
</template>

<style scoped>
.number-cell {
  text-align: right;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.number-cell--negative {
  color: var(--p-red-500);
}

.number-cell--positive {
  color: var(--p-primary-color);
}
</style>
