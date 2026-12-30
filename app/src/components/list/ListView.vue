<script setup lang="ts" generic="R extends ListRow, F extends ListFilters">
/*
 * A server-side list, declared the way a <Form> is: the view lists its
 * <Field>s, this draws the table.
 *
 * What every XxxListView used to copy by hand lives here once -- the lazy
 * DataTable wired to useResourceList, the skeleton rows, the error banner and
 * its Retry, the empty block -- plus what none of them had:
 *
 * - the COLUMN MENU: the user ticks and orders the columns (the cog), the
 *   choice is kept per list in localStorage, and `?fields=` asks for what is
 *   shown and nothing else;
 * - ROW REORDERING, when the caller hands a `resequence` route;
 * - a SELECTION mode, checkboxes kept across pages, whose ids come back
 *   through `v-model:selection` -- the building block of a many-to-many picker
 *   in a Dialog;
 * - `selectable`: the same checkboxes on a list still in display mode. While
 *   any row is checked, the `#header` (the filter bar) gives way to a
 *   <SelectionBar>: a counter that clears the selection, "Select all" taking
 *   the whole query, and a cog running the `selection-actions` on it -- see
 *   actions/actions.ts;
 * - ROW ACTIONS, the `actions` prop: the same `RecordAction` declarations as a
 *   card's "⋮" or a form's button column, drawn as icon buttons at the end of
 *   each row, run through useActionRunner -- the confirmation, the busy
 *   button, the refusal in the banner, the reload. The `#actions` slot stays
 *   for what is not an action (the pencil emitting `open`), drawn first.
 *
 * Like every view, it knows no route and no resource: `fetchPage` and
 * `resequence` are callbacks, so the layering rule holds and a Dialog can
 * mount it as is. A `source` (records/recordSource.ts) hands it the fetch,
 * the sort, the extra fields and both kinds of actions in one prop; a prop
 * given beside it wins. Under a container (RECORD_BROWSER, records/context.ts)
 * the filters, the URL, the mode and the selection are the container's, and
 * so are both bars: `#header` is then ignored.
 */
import Button from 'primevue/button'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import Menu from 'primevue/menu'
import Message from 'primevue/message'
import Tooltip from 'primevue/tooltip'
import {
  computed,
  inject,
  onMounted,
  onScopeDispose,
  provide,
  ref,
  shallowReactive,
  shallowRef,
  watch,
} from 'vue'

import { ApiError } from '@/api/client'
import { MAX_PAGE_SIZE, normaliseFilters, type ListFilters } from '@/api/list'
import { can } from '@/auth/permissions'
import {
  visibleButtons,
  type ActionEntry,
  type RecordAction,
  type SelectionAction,
  type SelectionEntry,
} from '@/components/actions/actions'
import SelectionBar from '@/components/actions/SelectionBar.vue'
import {
  selectionFilter,
  selectionMenuItems,
  type SelectionState,
} from '@/components/actions/selectionBar'
import {
  bindRecordView,
  RECORD_BROWSER,
  type RecordBrowserContext,
} from '@/components/records/context'
import { resolveSource, type RecordSource } from '@/components/records/recordSource'
import { useActionRunner } from '@/composables/useActionRunner'
import { usePublishedRecordSet } from '@/composables/usePublishedRecordSet'
import { useResourceList, type ListFetcher } from '@/composables/useResourceList'

import ColumnMenu from './ColumnMenu.vue'
import FieldDeclarations from './FieldDeclarations.vue'
import {
  columnPrefsKey,
  moveColumn,
  parseColumnPrefs,
  requestedFields,
  resolveColumns,
  serialiseColumnPrefs,
  toggleColumn,
  type ColumnPrefs,
  type ColumnState,
} from './columns'
import { LIST_CONTEXT, type ListColumn } from './context'
import { createDelayedFlag } from './delayedFlag'
import Cell from './fields/Cell.vue'
import type { ListRow } from './fields/types'
import { createResequenceQueue } from './resequence'
import {
  applyPageSelection,
  pageSelection,
  selectedIds,
  selectedRows,
  selectionFromIds,
  type Selection,
} from './selection'

/** Local, not app-wide: one screen using a tooltip does not justify a global directive. */
const vTooltip = Tooltip

const props = withDefaults(
  defineProps<{
    /** What a resource's views share -- read once, like the props it stands for. */
    source?: RecordSource<R, F>
    /** Required, here or in `source`. */
    fetchPage?: ListFetcher<R, F>
    /** From useFilter. Any change returns to page 1. */
    filters?: F
    /**
     * The filters the screen fixes and the user cannot change -- the account
     * of an account's movements. Sent with every request, over `filters`,
     * never in the URL, and part of what a selection action is handed: see
     * useResourceList's `domain`.
     */
    domain?: ListFilters
    /** The initial sort; the backend's own default ordering, ideally. */
    sortField?: string | null
    sortOrder?: 1 | -1
    /** What the backend accepts in `?ordering=`. A <Field sortable> outside it
        is not made sortable: its header would send a 422. */
    sortable?: readonly string[]
    pageSize?: number
    /** `compact` is the one-line pager of a list inside a Dialog. */
    paginator?: 'full' | 'compact' | 'none'
    /** Mirror page, sort and filters in the URL. ONLY a routed page sets it,
        and never in selection mode: a Dialog does not own the host's URL. */
    syncUrl?: boolean
    mode?: 'display' | 'selection'
    /**
     * A checkbox at the start of each row in display mode, and the selection
     * bar over the table while any is checked. OFF by default: a list with
     * nothing to do with a selection must not offer one. Ignored in selection
     * mode, which has its checkboxes already and whose selection is a VALUE,
     * not something to act on.
     */
    selectable?: boolean
    /**
     * The buttons of each row, after the `#actions` slot: one record at a
     * time, so a `multi` action is offered here too. Display mode only.
     */
    actions?: readonly ActionEntry<R>[]
    /** The cog of the selection bar: what can be run on the selected rows. */
    selectionActions?: readonly SelectionEntry<F>[]
    /** The selected ids: selection mode, or `selectable`. */
    selection?: readonly (string | number)[]
    /** Where the column choice is kept. Absent: not kept at all. */
    storageKey?: string
    /**
     * Saves a new row order: enables the drag handle. The list then holds
     * every row on one page, in `sequenceField` order, with no header sort --
     * a drag only means something in that order, and the route numbers only
     * the ids it is given.
     *
     * `offset` is where the first id sits in the whole list: always 0, unless
     * `resequencePaged`.
     */
    resequence?: (ids: string[], offset: number) => Promise<unknown>
    /**
     * Keep the paginator while reorderable: a drop sends the PAGE's order and
     * the index of its first row, for a route that numbers the ids from there
     * (the backend's `{ids, offset}`). OFF by default: a route numbering from
     * 1 whatever it is sent would renumber page 2 over page 1. A row moves
     * within its page only.
     */
    resequencePaged?: boolean
    sequenceField?: string
    /**
     * Keys asked for whatever the columns: what the view itself reads from a
     * row -- the name a Delete confirmation quotes, say. Without them, hiding
     * that column in the cog would quietly blank the sentence.
     */
    extraFields?: readonly string[]
    emptyText?: string
    /** A denser table, for a list inside a Dialog. */
    size?: 'small'
  }>(),
  {
    source: undefined,
    fetchPage: undefined,
    filters: undefined,
    domain: undefined,
    // Undefined, not their defaults: a default would hide the source's value
    // (see resolveSource).
    sortField: undefined,
    sortOrder: undefined,
    sortable: undefined,
    pageSize: 10,
    paginator: 'full',
    syncUrl: false,
    mode: 'display',
    selectable: false,
    actions: undefined,
    selectionActions: undefined,
    selection: () => [],
    storageKey: undefined,
    resequence: undefined,
    resequencePaged: false,
    sequenceField: 'sequence',
    extraFields: undefined,
    emptyText: 'No record yet.',
    size: undefined,
  },
)

const emit = defineEmits<{
  /** Every settled response, so a page header can show the count. */
  loaded: [total: number]
  'update:selection': [ids: string[]]
  /** The selected rows seen so far: what labels the chips of a many2many. */
  'selection-rows': [rows: R[]]
}>()

defineSlots<{
  /** The <Field> declarations. */
  default?(): unknown
  /** Above the table: the filter bar, typically. Replaced by the selection
      bar while a `selectable` list has a selection. */
  header?(scope: { loading: boolean; reload: () => Promise<void> }): unknown
  /** The buttons of a row, in the last column. Display mode only. */
  actions?(scope: { row: R }): unknown
  empty?(): unknown
}>()

// ------------------------------------------------------------------ columns

/** Filled in by the <Field>s of the default slot, in declaration order. */
const declared = shallowReactive(new Map<string, () => ListColumn>())

provide(LIST_CONTEXT, {
  register(name: string, column: () => ListColumn) {
    declared.set(name, column)
  },
  unregister(name: string) {
    declared.delete(name)
  },
})

const declarations = computed<ListColumn[]>(() => [...declared.values()].map((read) => read()))

function readPrefs(): ColumnPrefs | null {
  if (!props.storageKey) return null
  // Private mode, a full quota, a sandboxed iframe: the table must still work.
  try {
    return parseColumnPrefs(localStorage.getItem(columnPrefsKey(props.storageKey)))
  } catch {
    return null
  }
}

const prefs = ref<ColumnPrefs | null>(readPrefs())

/** Derived, not stored: a <Field> appearing later still finds its place. */
const columnState = computed<ColumnState[]>(() => resolveColumns(declarations.value, prefs.value))

function savePrefs(state: ColumnState[] | null): void {
  prefs.value = state ? parseColumnPrefs(serialiseColumnPrefs(state)) : null
  if (!props.storageKey) return
  try {
    const key = columnPrefsKey(props.storageKey)
    if (state) localStorage.setItem(key, serialiseColumnPrefs(state))
    else localStorage.removeItem(key)
  } catch {
    // Kept for this visit only: better than a column menu that does nothing.
  }
}

const visibleColumns = computed<ListColumn[]>(() => {
  const byName = new Map(declarations.value.map((column) => [column.name, column]))
  return columnState.value
    .filter((state) => state.visible)
    .map((state) => byName.get(state.name)!)
})

const columnMenu = ref<InstanceType<typeof ColumnMenu> | null>(null)

const menuColumns = computed(() => {
  const byName = new Map(declarations.value.map((column) => [column.name, column]))
  return columnState.value.map((state) => ({
    name: state.name,
    label: byName.get(state.name)!.label,
    visible: state.visible,
  }))
})

// --------------------------------------------------------------------- data

/** The container above, if any -- typed by the key for any filters, hence the cast. */
const browser = inject(RECORD_BROWSER, null) as RecordBrowserContext<F> | null

/** Its word over the props, read once: a list is not moved between containers. */
const binding = bindRecordView(
  {
    filters: props.filters,
    domain: props.domain ?? props.source?.domain,
    syncUrl: props.syncUrl,
    mode: props.mode,
  },
  browser,
)

/** The props a source stands for, merged with it once: neither is swapped
    under a mounted list. */
const settings = resolveSource(props.source, {
  fetchPage: props.fetchPage,
  sortField: props.sortField,
  sortOrder: props.sortOrder,
  sortable: props.sortable,
  extraFields: props.extraFields,
  recordActions: props.actions,
  selectionActions: props.selectionActions,
})

const orderable = computed(() => Boolean(props.resequence) && binding.mode === 'display')

const list = useResourceList<R, F>({
  fetchPage: settings.fetchPage,
  filters: binding.filters,
  domain: () => binding.domain ?? {},
  // EVERY row when orderable: the new order has to be sent whole -- unless the
  // route takes the page's offset.
  pageSize: props.resequence && !props.resequencePaged ? MAX_PAGE_SIZE : props.pageSize,
  sortField: props.resequence ? props.sequenceField : settings.sortField,
  sortOrder: settings.sortOrder,
  sortable: settings.sortable,
  syncUrl: binding.syncUrl,
  fields: () =>
    requestedFields(declarations.value, columnState.value, [
      ...settings.extraFields,
      ...(props.resequence ? [props.sequenceField] : []),
    ]),
  // The columns are only known once the <Field>s below have run their setup,
  // i.e. after this one: the first request leaves in onMounted.
  immediate: false,
})

const { rows, total, loading, error, first, pageSize, sortField, sortOrder, isInitialLoad } = list

onMounted(() => {
  void list.reload()
})

if (browser) {
  // Attached in onMounted, detached with the scope: on a switch the next view
  // mounts before this one is gone, and must not be detached by it.
  let detach: (() => void) | null = null
  onMounted(() => {
    detach = browser.attach({ reload: list.reload })
  })
  onScopeDispose(() => detach?.())
  watch(loading, (busy) => browser.setLoading(busy), { immediate: true })
}

/** Placeholder rows so the first paint has the table's real height. */
const skeletonRows = Array.from({ length: 5 }, (_, i) => ({ id: `skeleton-${i}` }) as R)

// On `loading` going false rather than on `total`: a reload landing on the same
// count must still be reported.
watch(loading, (busy) => {
  if (busy || error.value) return
  emit('loaded', total.value)
  browser?.setTotal(total.value)
})

/**
 * The table's loading mask, shown only for a request still running after
 * MASK_DELAY_MS -- see delayedFlag.ts for why not at once. The first load is
 * left out: the skeleton rows already say it.
 */
const MASK_DELAY_MS = 300
const masked = ref(false)
const mask = createDelayedFlag(MASK_DELAY_MS, (on) => {
  masked.value = on
})
watch(loading, (busy) => mask.set(busy && !isInitialLoad.value))
onScopeDispose(() => mask.dispose())

/** A header is sortable only when asked AND accepted -- and never while the
    rows ARE the sequence order. */
function isSortable(column: ListColumn): boolean {
  if (!column.sortable || orderable.value) return false
  return !settings.sortable || settings.sortable.includes(column.name)
}

if (import.meta.env.DEV) {
  watch(declarations, (columns) => {
    for (const column of columns) {
      if (column.sortable && settings.sortable && !settings.sortable.includes(column.name)) {
        console.warn(
          `<Field name="${column.name}" sortable>: not in the list's \`sortable\`, left unsortable.`,
        )
      }
    }
  })
}

// --------------------------------------------------------------- reordering

/**
 * The handle is offered only when a drop can be saved: every row on screen,
 * since past one page the order could not be sent whole, and a partial one
 * collides with the sequences it skips. A paged route numbers the page where
 * it sits, so any page can be saved.
 */
const reorderable = computed(
  () => orderable.value && (props.resequencePaged || total.value <= pageSize.value),
)

/** The order just dropped, shown until the next load carries the server's. */
const ordered = shallowRef<R[] | null>(null)
watch(rows, () => {
  ordered.value = null
})

const reorderError = ref<string | null>(null)

const resequenceQueue = createResequenceQueue((ids, offset) => props.resequence!(ids, offset), {
  onError(caught: unknown) {
    reorderError.value =
      caught instanceof ApiError ? caught.message : 'The new order could not be saved.'
  },
  onIdle() {
    void list.reload()
  },
})

function onRowReorder(event: { value: R[] }): void {
  ordered.value = event.value
  reorderError.value = null
  resequenceQueue.push(
    event.value.map((row) => String(row.id)),
    props.resequencePaged ? first.value : 0,
  )
}

// ---------------------------------------------------------------- selection

const selected = shallowRef<Selection<R>>(new Map())

// The caller's ids are the truth -- the container's, else the v-model's; rows
// already seen are kept to label them.
watch(
  () => (browser ? browser.selection.value : props.selection),
  (ids) => {
    const mine = selectedIds(selected.value)
    if (ids.length === mine.length && ids.every((id, i) => String(id) === mine[i])) return
    selected.value = selectionFromIds(selected.value, ids)
  },
  { immediate: true },
)

const displayed = computed<R[]>(() => (isInitialLoad.value ? skeletonRows : (ordered.value ?? rows.value)))

// What a form opened from here walks with its previous / next buttons: the
// rows in the order they are SHOWN, a drag included.
usePublishedRecordSet(binding.syncUrl, () =>
  isInitialLoad.value ? null : (ordered.value ?? rows.value).map((row) => String(row.id)),
)

/**
 * "Select all" was clicked: every record of the query, ids unknown -- the
 * pages never shown were never loaded. `selected` is empty meanwhile.
 */
const allSelected = browser?.allSelected ?? ref(false)

const selectionState = computed<SelectionState>(() => ({
  all: allSelected.value,
  ids: selectedIds(selected.value),
}))

const pageSelected = computed<R[]>(() =>
  allSelected.value ? rows.value : pageSelection(selected.value, rows.value),
)

/** The checkbox column: selection mode, or a selectable list. */
const checkable = computed(
  () => binding.mode === 'selection' || (props.selectable && binding.mode === 'display'),
)

function setSelected(next: Selection<R>): void {
  selected.value = next
  if (browser) browser.selection.value = selectedIds(next)
  emit('update:selection', selectedIds(next))
  emit('selection-rows', selectedRows(next))
}

function onSelectionChange(checked: R[] | R | null): void {
  const checkedRows = Array.isArray(checked) ? checked : checked ? [checked] : []
  // A box unchecked under "all" leaves it, keeping this page's checked rows:
  // the ids of the other pages were never known, there is nothing to keep.
  const base = allSelected.value ? new Map<string, R | null>() : selected.value
  allSelected.value = false
  setSelected(applyPageSelection(base, rows.value, checkedRows))
}

function clearSelection(): void {
  allSelected.value = false
  setSelected(new Map())
}

/** `v-model:selection` then reads `[]`: it carries picked ids, and there are none. */
function selectAll(): void {
  allSelected.value = true
  setSelected(new Map())
}

// ----------------------------------------------------------- selection bar

/** Something checked to act on -- not a picker's value. */
const selectionActive = computed(
  () =>
    props.selectable &&
    binding.mode === 'display' &&
    (allSelected.value || selected.value.size > 0),
)

/** The bar replaces the header from the first checked row to the last --
    unless a container draws it. */
const barShown = computed(() => selectionActive.value && binding.ownsBars)

/**
 * A selection belongs to the query it was made in. The bar hides the filters,
 * but the URL can still change them (Back), and so can the domain: "all" would
 * then mean other records than the counter says, and picked rows would act
 * outside what is shown. Not in selection mode, whose selection is a VALUE the
 * user builds across searches.
 */
watch(
  () => JSON.stringify(normaliseFilters(list.requestFilters())),
  () => {
    if (selectionActive.value) clearSelection()
  },
)

const runner = useActionRunner()
const actionError = runner.error
const running = runner.running

/**
 * On the WHOLE selection -- other pages included, or the whole query on "all":
 * the counter said that many.
 * Cleared once the run succeeds -- the set has been acted on, and its ids may
 * no longer exist (a delete) or match what the user picked them for.
 */
async function runSelectionAction(action: SelectionAction<F>): Promise<void> {
  const filter = selectionFilter(selectionState.value, list.requestFilters(), binding.domain)
  const outcome = await runner.execute(action, filter)
  if (outcome.status !== 'done') return
  clearSelection()
  if (action.reload) void list.reload()
}

/** Outside the DataTable, like the ColumnMenu: the bar is in its `#header`,
    remounted on every table render, and would close a Menu of its own. */
const selectionMenu = ref<InstanceType<typeof Menu> | null>(null)

const selectionItems = computed(() =>
  selectionMenuItems(settings.selectionActions, can, running.value !== null, (action) => {
    void runSelectionAction(action)
  }),
)

// -------------------------------------------------------------- row actions

/**
 * The buttons of each row shown, by id. A computed, not a call in the
 * template: `can()` instantiates the store on every evaluation, and every
 * render would ask every condition of every row again.
 */
const rowButtons = computed(() => {
  const buttons = new Map<string, RecordAction<R>[]>()
  if (binding.mode !== 'display' || !settings.recordActions.length) return buttons
  for (const row of rows.value) {
    buttons.set(String(row.id), visibleButtons(settings.recordActions, [row], can))
  }
  return buttons
})

/** The row whose action runs: its button spins, the others are disabled. */
const runningRow = ref<string | null>(null)

/**
 * A list has no form to re-seed: an answered record means a reload too, as
 * on a card grid.
 */
async function runRowAction(action: RecordAction<R>, row: R): Promise<void> {
  runningRow.value = String(row.id)
  try {
    const outcome = await runner.execute(action, [row])
    if (outcome.status === 'done' && (action.reload || outcome.result)) void list.reload()
  } finally {
    runningRow.value = null
  }
}

// ---------------------------------------------------------------- paginator

const showPaginator = computed(() => {
  if (props.paginator === 'none') return false
  // One page of everything -- always the case when reorderable -- leaves a
  // compact pager nowhere to go. The full one stays: it carries the page size.
  if (props.paginator === 'compact' || (props.resequence && !props.resequencePaged)) {
    return total.value > pageSize.value
  }
  return true
})

const paginatorTemplate = computed(() =>
  props.paginator === 'compact'
    ? 'PrevPageLink CurrentPageReport NextPageLink'
    : 'FirstPageLink PrevPageLink CurrentPageReport NextPageLink LastPageLink RowsPerPageDropdown',
)

defineExpose({ reload: list.reload, reset: list.reset })
</script>

<template>
  <div class="list-view">
    <!-- The declarations: mounted so they register, never shown. Through
         FieldDeclarations, never inline: see that file. -->
    <div hidden><FieldDeclarations><slot /></FieldDeclarations></div>

    <Message v-if="error" severity="error" :closable="false">
      <div class="list-view__error">
        <span>{{ error }}</span>
        <Button label="Retry" size="small" severity="danger" outlined @click="list.reload" />
      </div>
    </Message>

    <Message v-if="reorderError" severity="error" :closable="false">{{ reorderError }}</Message>

    <!-- A refused action, on a row or the selection: closable, the rows behind
         it are still valid. -->
    <Message v-if="actionError" severity="error" closable @close="actionError = null">
      {{ actionError }}
    </Message>

    <DataTable
      lazy
      row-hover
      data-key="id"
      removable-sort
      :size="size"
      :value="displayed"
      :loading="masked"
      :paginator="showPaginator"
      :total-records="total"
      :first="first"
      :rows="pageSize"
      :rows-per-page-options="paginator === 'full' ? [10, 20, 50, 100] : undefined"
      :sort-field="sortField ?? undefined"
      :sort-order="sortOrder"
      :paginator-template="paginatorTemplate"
      current-page-report-template="{first}–{last} of {totalRecords}"
      :selection="checkable ? pageSelected : undefined"
      @update:selection="onSelectionChange"
      @page="list.onPage"
      @sort="list.onSort"
      @row-reorder="onRowReorder"
    >
      <template v-if="($slots.header && binding.ownsBars) || barShown" #header>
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
        <slot v-else name="header" :loading="loading" :reload="list.reload" />
      </template>

      <template #empty>
        <slot name="empty">
          <p class="list-view__empty">{{ emptyText }}</p>
        </slot>
      </template>

      <!-- Every column carries a `column-key`: PrimeVue keys its cells by
           `columnKey || field || index`, so a keyless column would be
           REMOUNTED whenever a column is ticked in before it -- closing the
           cog's menu under the user's click. -->
      <Column
        v-if="checkable"
        column-key="__selection"
        selection-mode="multiple"
        style="width: 3rem"
      />

      <Column v-if="reorderable" column-key="__reorder" row-reorder style="width: 2.5rem" />

      <Column
        v-for="column in visibleColumns"
        :key="column.name"
        :column-key="column.name"
        :field="column.name"
        :sortable="isSortable(column)"
        :style="column.width ? { width: `${column.width}%` } : undefined"
        :header-class="column.align === 'end' ? 'list-view__header--end' : undefined"
      >
        <template #header>
          <span class="list-view__label">
            {{ column.label }}
            <i
              v-if="column.help"
              v-tooltip.top="column.help"
              class="pi pi-info-circle list-view__help"
              :aria-label="column.help"
            />
          </span>
        </template>
        <template #body="{ data }">
          <Cell :column="column" :row="data" :loading="isInitialLoad" />
        </template>
      </Column>

      <!-- Last column: the row's buttons, and the cog above them. -->
      <Column
        column-key="__actions"
        style="width: 1%"
        body-class="list-view__actions"
        header-class="list-view__actions"
      >
        <template #header>
          <Button
            v-if="declarations.length > 1"
            icon="pi pi-cog"
            text
            rounded
            size="small"
            severity="secondary"
            aria-label="Choose the columns"
            aria-haspopup="true"
            @click="columnMenu?.toggle($event)"
          />
        </template>
        <template #body="{ data }">
          <div v-if="binding.mode === 'display' && !isInitialLoad" class="list-view__buttons">
            <slot name="actions" :row="data" />
            <!-- A row button defaults to `secondary`, not the primary colour a
                 form's column uses: a column of green icons down the table
                 would outshout the data. -->
            <Button
              v-for="action in rowButtons.get(String(data.id))"
              :key="action.key"
              v-tooltip.top="action.icon ? action.label : undefined"
              :icon="action.icon"
              :label="action.icon ? undefined : action.label"
              :aria-label="action.label"
              :severity="action.severity ?? 'secondary'"
              :size="size"
              text
              rounded
              :loading="running === action.key && runningRow === String(data.id)"
              :disabled="running !== null"
              @click="runRowAction(action, data)"
            />
          </div>
        </template>
      </Column>
    </DataTable>

    <!-- Outside the table, on purpose: see ColumnMenu. -->
    <ColumnMenu
      ref="columnMenu"
      :columns="menuColumns"
      @toggle="savePrefs(toggleColumn(columnState, $event))"
      @move="(from, to) => savePrefs(moveColumn(columnState, from, to))"
      @reset="savePrefs(null)"
    />

    <Menu v-if="selectable" ref="selectionMenu" :model="selectionItems" popup />
  </div>
</template>

<style scoped>
.list-view {
  display: grid;
  /* minmax(0, ...) and not the implicit `auto` track: a grid item is as wide
     as its content by default, so a table of many columns would push out of
     its card instead of scrolling inside it. */
  grid-template-columns: minmax(0, 1fr);
  gap: 0.5rem;
}

.list-view__error {
  display: flex;
  align-items: center;
  gap: 1rem;
  flex-wrap: wrap;
}

.list-view__empty {
  margin: 0;
  padding: 1.5rem 0;
  text-align: center;
  color: var(--app-muted);
}

.list-view__label {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
}

.list-view__help {
  font-size: 0.8rem;
  color: var(--app-muted);
}

.list-view__buttons {
  display: flex;
  justify-content: flex-end;
  gap: 0.25rem;
  white-space: nowrap;
}

:deep(.list-view__actions) {
  text-align: right;
}

:deep(.list-view__actions .p-datatable-column-header-content) {
  justify-content: flex-end;
}

:deep(.list-view__header--end .p-datatable-column-header-content) {
  justify-content: flex-end;
}
</style>
