<script setup lang="ts">
import Message from 'primevue/message'
import SelectButton from 'primevue/selectbutton'
import { computed } from 'vue'

import FieldWrapper from './FieldWrapper.vue'
import { pickedChoice, selectedChoice } from './selectionToggle'
import type { FieldValue, WidgetProps } from './types'
import { normaliseChoices } from './values'

/*
 * A selection as a row of buttons -- PrimeVue's SelectButton -- rather than
 * SelectionField's dropdown: for two to four choices that read better side by
 * side (an invoice or a receipt). Same `options.choices`, same value: a
 * `FieldValue` string or number, so <Form> sees no difference.
 *
 * No "unset": a click on the lit button keeps it lit, as a switch would, so
 * meant for a column with a default. An empty or unknown value lights none
 * until the user picks. See selectionToggle.ts for both rules.
 *
 * No single focusable element, so no `input-id`: the label is tied to the
 * group through `aria-labelledby`, as ColorIntegerField does.
 */
const props = defineProps<WidgetProps>()
const emit = defineEmits<{ 'update:modelValue': [value: FieldValue] }>()

const choices = computed(() => normaliseChoices(props.options?.choices))
const selected = computed(() => selectedChoice(props.modelValue, choices.value))

function onSelect(next: unknown): void {
  const value = pickedChoice(next, choices.value)
  if (value !== undefined && value !== props.modelValue) emit('update:modelValue', value)
}
</script>

<template>
  <FieldWrapper
    :label="label"
    :help="help"
    :required="required"
    :error="error"
    v-slot="{ labelId }"
  >
    <SelectButton
      v-if="choices.length"
      class="selection-toggle"
      :model-value="selected"
      :options="choices"
      option-label="label"
      option-value="value"
      :allow-empty="false"
      :disabled="readonly"
      :invalid="invalid"
      :aria-labelledby="label ? labelId : undefined"
      @update:model-value="onSelect"
    />
    <!-- As in SelectionField: an empty list is a configuration mistake. -->
    <Message v-else severity="warn" :closable="false">
      No choices configured: set <code>options.choices</code>.
    </Message>
  </FieldWrapper>
</template>

<style scoped>
/* FieldWrapper is a grid, which would stretch the buttons across the column. */
.selection-toggle {
  justify-self: start;
}
</style>
