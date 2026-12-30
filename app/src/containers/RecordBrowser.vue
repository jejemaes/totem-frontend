<script setup lang="ts" generic="R extends ListRow, F extends ListFilters">
/*
 * A resource's records, whatever draws them: the filter bar -- or the
 * selection bar while records are checked -- above ONE view, the slot named
 * by `viewType`. It knows no resource: the views come in through slots, the
 * rest from `source` (records/recordSource.ts).
 *
 * The filter set and the selection live HERE, not in the view, so a switch
 * between the table and the cards keeps the filters, and the bar is not
 * remounted under the user's typing. The views reach them through
 * RECORD_BROWSER (records/context.ts) and draw no bar of their own. Only the
 * mounted view writes the URL -- the page mounts one slot at a time -- so the
 * query string still has one writer.
 *
 * A switch empties the selection: page 1 of the new view is not where the
 * records were checked, and a counter naming records out of sight would
 * surprise. The page goes back to 1 too, but that is the URL's: useViewType.
 *
 * What the page still does itself: its header, the switcher, and listening
 * to the view it puts in each slot (`@open`, `@loaded`) -- it writes that
 * slot's content, the container cannot.
 *
 * `mode="selection"` makes it a picker: the checked ids are a VALUE
 * (`v-model:selection`, a many2many's), built across searches -- no selection
 * bar, no actions, never the URL. `filter` hands it a filter set its caller
 * owns, for a container around this one writing keys of its own (the file
 * manager's folder panel).
 */
import Menu from 'primevue/menu'
import Message from 'primevue/message'
import { computed, provide, ref, watch } from 'vue'

import type { ListFilters } from '@/api/list'
import { can } from '@/auth/permissions'
import type { SelectionAction } from '@/components/actions/actions'
import SelectionBar from '@/components/actions/SelectionBar.vue'
import {
  selectionFilter,
  selectionMenuItems,
  type SelectionState,
} from '@/components/actions/selectionBar'
import type { FilterValues } from '@/components/filters/filters'
import MultiRecordFilters from '@/components/filters/MultiRecordFilters.vue'
import type { ListRow } from '@/components/list/fields/types'
import { RECORD_BROWSER, type RecordViewMode } from '@/components/records/context'
import type { RecordSource } from '@/components/records/recordSource'
import { humanizeField, useActionRunner } from '@/composables/useActionRunner'
import { useFilter, type RecordFilters } from '@/composables/useFilter'

import { createViewSlot } from './recordBrowser'

const props = withDefaults(
  defineProps<{
    /** Read once, like the filter set built from it. */
    source: RecordSource<R, F>
    /** The slot mounted: `list`, `card`, `chart` -- the page's `?view_type=`. */
    viewType: string
    /** Mirror page, sort and filters in the query string. ONLY the routed page sets it. */
    syncUrl?: boolean
    /** Over the source's own `domain`: see RecordSource. */
    domain?: ListFilters
    mode?: RecordViewMode
    /** A filter set owned by the caller. Without it the container makes its own. Read once. */
    filter?: RecordFilters<F>
    searchPlaceholder?: string
    /** Over the source's own `searchKey`: see RecordSource. */
    searchKey?: string
  }>(),
  {
    syncUrl: false,
    domain: undefined,
    mode: 'display',
    filter: undefined,
    searchPlaceholder: undefined,
    searchKey: undefined,
  },
)

/** The checked ids: the picker's value in selection mode, the bar's set otherwise. */
const selection = defineModel<string[]>('selection', { default: () => [] })

const domain = props.domain ?? props.source.domain
const searchKey = props.searchKey ?? props.source.searchKey

// EXPLICIT syncUrl: useFilter reads the URL by default. Never in selection
// mode: a picker sits in a Dialog over a page whose query string is not its own.
const filter =
  props.filter ??
  useFilter<F>(props.source.filterFields, {
    syncUrl: props.syncUrl && props.mode === 'display',
    searchKey,
  })
const { filters, setFilters, updateFilters, activeFilters } = filter
/** The bar's view of the same object: `F` is generic here, the bar takes any filter set. */
const barFilters = filters as unknown as Readonly<FilterValues>

const allSelected = ref(false)
/** The mounted view's count of records: what "Select all N" names. */
const total = ref(0)
const loading = ref(false)

const views = createViewSlot()

provide(RECORD_BROWSER, {
  filter,
  domain,
  syncUrl: props.syncUrl,
  mode: props.mode,
  selection,
  allSelected,
  attach: views.attach,
  setLoading(busy: boolean) {
    loading.value = busy
  },
  setTotal(count: number) {
    total.value = count
  },
})

function reload(): Promise<void> {
  return views.current()?.reload() ?? Promise.resolve()
}

// ------------------------------------------------------------- selection

const selectionState = computed<SelectionState>(() => ({
  all: allSelected.value,
  ids: selection.value,
}))

/** The bar replaces the filters from the first checked record to the last --
    never over a picker, whose selection is a value, not something to act on. */
const barShown = computed(
  () => props.mode === 'display' && (allSelected.value || selection.value.length > 0),
)

function clearSelection(): void {
  allSelected.value = false
  selection.value = []
}

/** Ids unknown under "all": `selection` is empty meanwhile. */
function selectAll(): void {
  allSelected.value = true
  selection.value = []
}

// Not a picker's: its value is the user's, whatever view shows it.
watch(
  () => props.viewType,
  () => {
    if (props.mode === 'display') clearSelection()
  },
)

// A refused field named as the mounted view shows it -- a table's column
// header -- else its API name humanized: the selection bar has no field to
// highlight, the banner is all the user gets.
const runner = useActionRunner(undefined, {
  labelOf: (field) => views.current()?.labelOf?.(field) ?? humanizeField(field),
})
const { running, error: actionError } = runner

/**
 * On the WHOLE selection -- or the whole query on "all", built from the same
 * filters and domain the view's requests carry. Cleared once the run
 * succeeds: the set has been acted on, and its ids may no longer exist.
 */
async function runSelectionAction(action: SelectionAction<F>): Promise<void> {
  const requestFilters = { ...filters, ...(domain ?? {}) } as F
  const outcome = await runner.execute(
    action,
    selectionFilter(selectionState.value, requestFilters, domain),
  )
  if (outcome.status !== 'done') return
  clearSelection()
  if (action.reload) void reload()
}

/** Outside the bar, like ListView's: a Menu inside a remounted bar closes under the click. */
const selectionMenu = ref<InstanceType<typeof Menu> | null>(null)

const selectionItems = computed(() =>
  selectionMenuItems(props.source.selectionActions ?? [], can, running.value !== null, (action) => {
    void runSelectionAction(action)
  }),
)

defineExpose({ reload })
</script>

<template>
  <div class="record-browser">
    <SelectionBar
      v-if="barShown"
      :selection="selectionState"
      :total="total"
      :actions="selectionItems.length > 0"
      :busy="running !== null"
      @clear="clearSelection"
      @select-all="selectAll"
      @menu="selectionMenu?.toggle($event)"
    />
    <MultiRecordFilters
      v-else
      :fields="source.filterFields"
      :filters="barFilters"
      :active-filters="activeFilters"
      :loading="loading"
      :search-key="searchKey"
      :search-placeholder="searchPlaceholder"
      @apply="setFilters"
      @patch="updateFilters"
      @refresh="reload"
    />

    <!-- A refused selection action: closable, the records behind it are still valid. -->
    <Message v-if="actionError" severity="error" closable @close="actionError = null">
      {{ actionError }}
    </Message>

    <slot :name="viewType" />

    <Menu ref="selectionMenu" :model="selectionItems" popup />
  </div>
</template>

<style scoped>
.record-browser {
  display: grid;
  /* minmax(0, ...): a table of many columns scrolls inside, never pushes out. */
  grid-template-columns: minmax(0, 1fr);
  gap: 0.75rem;
}
</style>
