# CLAUDE.md

Guidance for Claude Code working in this repository.

Written in English on purpose. `README.md` and `docs/` are the human-facing documentation and are
in French; this file is about the code, and code comments here are English throughout — see
*House rules*.

## What this is

The administration SPA of the Totem SaaS: Vue 3 + TypeScript, bundled by Vite, served by nginx,
routed per tenant domain by `totem-proxy`. It talks to `totem-backend` (Django + django-ninja)
over a same-origin REST API — no CORS, no axios, relative URLs only.

Sibling repositories, checked out next to this one:

| Path               | Role                                                          |
| ------------------ | ------------------------------------------------------------- |
| `../totem-backend` | Django API (`/api/v1`, JWT auth under `/auth/`), media nginx  |
| `../totem-proxy`   | OpenResty; resolves the tenant from `Host`, splits front/back |

## Repository layout

```
Makefile              # THE command interface: everything runs in Docker
docker-compose.yml    # services: vite (dev), nginx (profile "preview")
default.env           # committed dev defaults; .env is gitignored
docker/               # multi-stage Dockerfile + nginx spa.conf.template
docs/commands.md      # command table and troubleshooting (French)
README.md             # deployment, proxy, auth, pagination (French)
app/                  # the Vue project -- package.json lives HERE, not at the root
  vite.config.ts  tsconfig.json  env.d.ts  index.html
  src/
    main.ts  App.vue  styles/main.css
    api/          client.ts (fetch wrapper), list.ts (pagination contract), groupBy.ts
    auth/         tokenApi.ts, refresh.ts, tokenStorage.ts, authStore.ts (Pinia), systemStore.ts,
                  permissions.ts
    components/   ColorDot.vue, ColorTag.vue, colors.ts, ViewSwitcher.vue + viewSwitcher.ts
      file/       FileViewer.vue (image / PDF / icon by mimetype), PdfViewer.vue (lazy, PDF.js)
      upload/     UploadButton.vue (pick, limits, optional #form Dialog, send via an `upload` callback)
      actions/    actions.ts (RecordAction: card menus, form buttons, list bulk actions)
      card/       CardView.vue, Field.vue, CardRecord.vue, context.ts, cardView.ts, fields/
      chart/      ChartView.vue, Field.vue, context.ts, prefs.ts, series.ts, fields/
      form/       Form.vue, FormView.vue, context.ts, FieldSwitch, FormColumns, FieldGroup,
                  fields/, widget/
      filters/    MultiRecordFilters.vue, filters.ts
      records/    recordSource.ts (what a resource's record views share: RecordSource),
                  context.ts (RECORD_BROWSER: what a container hands the view it mounts)
      list/       ListView.vue, Field.vue, context.ts, ColumnMenu.vue, DeleteButton.vue, fields/
    composables/  useResourceList.ts, useResourceGroups.ts, useResourceForm.ts, useFilter.ts,
                  useActionRunner.ts, useTheme.ts
    layouts/      AdminLayout.vue, BlankLayout.vue, AppMenu.vue, menu.ts
    plugins/      primevue.ts
    resources/    one module per backend endpoint
    router/       index.ts (all routes + the single guard), constants.ts
    containers/   RecordBrowser.vue (filter bar + selection bar above one view), recordBrowser.ts,
                  RecordEditor.vue (actions, pager, breadcrumbs, leave guard around one form),
                  recordEditor.ts; specific ones: DocumentFileManager, UserEditor
    pages/        routed screens: chrome + navigation; contacts/, settings/, website/;
                  demo/ (the /form-demo sections: demo screens, in containers, not views)
    views/        reusable list/form views, router-free; same feature folders
```

`app/` holds the application, the root holds the infrastructure — the same split as
`totem-backend`'s `src/`.

Stack: `vue` 3.5, `vue-router` 4.5, `pinia` 2.3, `primevue` 4.5 (Aura preset) + `primeicons`,
`@tiptap/*` 3.31 for the rich-text widget, `chart.js` 4.5 (drawn through `primevue/chart`),
`pdfjs-dist` 5.7 for the PDF viewer (a lazy chunk, with its worker), `vitest` 4, `vue-tsc`, `typescript` 5.7, `vite` 6.
Every version is pinned exactly, with no `^` — keep it that way.

## Commands

**`node` and `npm` are not installed on the host.** Every command runs in a container, and the
root `Makefile` is the only interface. `make` alone prints the list.

```bash
make install             # build the dev image, then npm ci
make dev                 # Vite dev server with HMR on http://localhost:5173
make typecheck           # vue-tsc --noEmit
make test                # vitest run   (make test WATCH=1 to watch)
make build               # production bundle into app/dist/
make preview             # nginx serving the bundle on http://localhost:3006/tabou/
make add PKG=primevue    # add a dependency  (PKG="-D vitest" for a dev one)
make sh                  # a shell in the dev container
make clean               # containers + node_modules volume + app/dist
```

Never suggest a bare `npm …` on the host: it will fail. CI (`.github/workflows/tests.yml`) does
run the toolchain natively, and that is the only place it does — "no node on the host" is a fact
about the dev machine, not about GitHub runners.

**Before calling any change done: `make typecheck && make test`.** Both are CI gates, along with
`make build` (`npm run build` is itself `vue-tsc --noEmit && vite build`).

**There is no linter and no formatter** — no ESLint, no Prettier. `.editorconfig` (LF, utf-8,
2-space indent, final newline, no trailing whitespace) is the only mechanical authority; the rest
is upheld by hand. Match the surrounding code.

Add dependencies with `make add`, never by editing `package.json` by hand: the lockfile and the
`node_modules` volume have to stay in step. Justify each new dependency before adding it; the
toolchain is kept deliberately small.

## House rules

1. **English in all code.** Comments, identifiers, UI labels, placeholders, help text, error
   messages, `meta.title`, and commit messages. Several older screens still hold French strings —
   `views/settings/UserListView.vue` is French while `UserFormView.vue` next to it is English — so
   do **not** match a neighbouring French file. Retranslating them is a separate, explicitly
   requested job. `README.md` and `docs/` stay in French.

2. **Never mutate the `totem-backend` database.** When work here needs backend data (roles,
   permissions, fixtures), give a copy-pasteable command and let the owner run it. Bootstrapping
   an *empty* database with `manage.py populate` is fine; changing existing rows is not.
   Implement and verify everything that does not depend on that data, then state plainly what
   could not be verified.

3. **Do not widen the generic form framework's shared contract as a side effect.**
   `app/src/components/form/` is used by every screen. Adding a *new widget* whose value is still a
   `FieldValue` is a welcome additive extension — that is how `date`, `color`, `datetime` and
   `html` arrived. Changing `FieldValue` itself, or the way `Form.vue` compares values, has every
   form as its blast radius: it has happened exactly once, when `many2many_tags` needed a list, and
   it forced `sameFieldValue` to grow set comparison. That is a decision to raise explicitly, never
   something to slip into a feature. When a field's value is not expressible as a `FieldValue`,
   propose a **detached** widget under `form/widget/` first (see `UserRolesSelectionWidget.vue`) and
   name what the view must then re-implement itself: value ownership, dirty tracking, re-seeding on
   record change, server-error routing, readonly propagation. A narrow documented hook on
   `useResourceForm` (`onLoaded`, `hasExternalChanges`) is the accepted middle ground.

4. **A new capability inside a widget defaults to off.** It becomes an entry in `FieldOptions`,
   opted into by the one `<Field>` that needs it — `options.allowWidget` on `HtmlField` is the
   model, and it mirrors the backend flag's own name and default
   (`HtmlFieldMixin(allow_widget=False)`), which is what makes the correspondence checkable.

5. **Comment the *why*, not the *what*.** Every module opens with a header comment stating why it
   exists and what would break otherwise; inline comments name the rejected alternative and its
   failure mode. This is the strongest convention in the repo — keep writing them.
   `api/client.ts`, `components/form/context.ts`, `composables/useResourceForm.ts` and
   `resources/users.ts` are the models.

## Architecture

### Boot order

`app/src/main.ts`, and the order is load-bearing:

```ts
initTheme()                 // before mount, so there is no flash of the wrong theme
const app = createApp(App)
installPrimeVue(app)
app.use(createPinia())      // must precede the router: the guard calls useAuthStore()
app.use(router)
app.mount('#app')
```

### The layering rule

```
api/  ──▶  resources/  ──▶  views/  ──▶  containers/  ──▶  pages/  ──▶  router/
(wire)     (per model)      (content)    (bars + views)    (route)
                              ▲
                         composables/ (display state)
```

- `api/` is the wire contract: pure TypeScript, no Vue, no knowledge of any model.
- `resources/` owns one endpoint each: its path, its `?fields=` list, its row/detail types, its
  accepted filters, its CRUD functions.
- `composables/` own display state (paging, sorting, debouncing, dirtiness, errors).
- `views/` wire the three together, declare the fields and columns, and build payloads. A view
  is reusable — the same `ContactTagListView` serves `/contact-tags` and could sit in a `Dialog` —
  so it **never imports `vue-router` or `@/router`, never renders `RouterLink`, `.page` or an
  `<h1>`**. Props in (`id`, `syncUrl`, `pageSize`), events out (`open`, `loaded`, `saved`,
  `cancel`, `deleted`, `title`). `can()` and `useConfirm()` are fine: neither needs a route.
- `pages/` are what the router mounts: the page header (title, count, the **New** button) around
  one or more views, and the translation of their events into navigation — carrying
  `route.query` so Back lands on the same page/sort/filters, and the create redirect to the
  new record's edit route. A page holds no `DataTable` and no `<Field>`.
- `containers/` assemble: the filter bar and the selection bar above ONE view, mounted from a
  slot the page fills. `RecordBrowser` is generic -- it imports no view and knows no resource
  (a `source` and slots); a container with behaviour of its own (a folder panel) may be
  specific. NOT the abandoned `modules/` design of 2026-09: a container is a layer between
  views and pages, never a per-feature folder holding all of a feature's code. `views/` never
  import `containers/`.
- Several views of one model on one page (a list or cards toggle) mount one at a time, one
  slot of a `<RecordBrowser :view-type>`: only the mounted one writes the query string.

**The load-bearing invariant: a composable never imports a `resources/` module.** It receives
`fetchPage`, or `fetchOne` / `create` / `update`, as callbacks. That is what makes
`useResourceList` and `useResourceForm` resource-agnostic and testable with fake functions — no
`fetch` mocking, no component mounting. Do not break it for convenience.

Related: every piece of state in those two composables lives *inside* the function. Never hoist a
`ref` to module scope there. `useTheme` is app-wide state and is the one deliberate exception.

### The race-ticket idiom

Repeated verbatim in `useResourceList`, `useResourceForm.load` and `UserRolesSelectionWidget`, and
worth copying rather than reinventing: a monotonic `let seq = 0` ticket gates every state write, an
`AbortController` aborts the superseded request, and `onScopeDispose(() => inFlight?.abort())`
cleans up. Without it, an older response landing last contradicts the sort arrow the user sees.

### Registries — everything is declared as data

No decorators, no auto-discovery, no `import.meta.glob`:

| What           | Where                                                       |
| -------------- | ----------------------------------------------------------- |
| Widgets        | `WIDGETS` in `form/fields/Field.vue` + the `Widget` union in `form/fields/types.ts` |
| List cells     | `LIST_WIDGETS` in `list/fields/Cell.vue` + the `ListWidget` union in `list/fields/types.ts` |
| Chart fields   | the `ChartWidget` union in `chart/fields/types.ts`, read by `chart/fields/labels.ts` |
| Card fields    | `CARD_WIDGETS` in `card/fields/CardWidget.vue` + the `CardWidget` union in `card/fields/types.ts` |
| Routes         | the `routes` array in `router/index.ts`                     |
| Sidebar menu   | the `menu` array in `layouts/menu.ts`                       |
| Colour palette | `FIELD_COLORS` / `MAX_COLOR_INDEX` in `components/colors.ts` |
| HTML toolbar   | `HTML_TOOLBAR_GROUPS` in `form/fields/html.ts`              |
| Role groups    | `ROLE_GROUP_LABELS` in `form/widget/userRolesSelection.ts`  |

A colour is stored as a **palette index 0..15**, mirroring a backend check constraint — growing
`FIELD_COLORS` is therefore a backend change too.

The only DI mechanism is `provide`/`inject` with a typed `InjectionKey`: `FORM_CONTEXT`, and its
counterparts `LIST_CONTEXT`, `CHART_CONTEXT` and `CARD_CONTEXT`, each provided by one component to
the `<Field>`s of its slot -- plus `CARD_RECORD`, provided per card by `CardRecord.vue`, and
`RECORD_BROWSER` (`components/records/context.ts`), provided by a container to the ListView,
CardView or ChartView it mounts. Pinia holds the
session only: `authStore`, and `systemStore` -- the deployment's settings (`GET /system/`),
loaded by the guard once per session, dropped on sign-out, every flag OFF while unknown (and
`defaultCurrency` null).

## Routing and screens

Everything is in `app/src/router/index.ts`: one `routes` array, one `beforeEach` guard, one
`afterEach` setting `document.title`. Views are **statically imported** (only `HtmlField` is lazy).
`HOME_ROUTE` lives in `router/constants.ts` because the router imports every view, so a view
importing the router back would be a circular import.

`RouteMeta` is typed by module augmentation inside `router/index.ts`:

```ts
auth?: 'required' | 'none' | 'guest-only'   // default 'required'
permissions?: string[]                      // ALL must be held
title?: string
```

Two top-level `path: '/'` entries choose the layout: `AdminLayout` (the signed-in area) and
`BlankLayout` (`/`, `/diagnostic`, `/form-demo`, `/login`, `/403`, the catch-all).

### The per-resource three-route shape

Each resource declares **three sibling routes**, never nested under the list — a child route would
keep the list mounted and its `syncUrl` watcher would fight the form over the query string:

```
contacts        → ContactsPage   (ContactListView)   [totem.contact.read]
contacts/new    → ContactPage    (ContactFormView)   [totem.contact.create]
contacts/:id    → ContactPage    (ContactFormView)   [totem.contact.read, totem.contact.update]
```

Paths mirror the API's own (`/contacts`, `/contact-tags`, `/website/menus`, `/website/pages`).
Names are kebab-case, singular for the forms: `contacts` / `contact-create` / `contact-edit`,
`website-menus` / `website-menu-create` / `website-menu-edit`, `settings-users` / … One component
serves create and edit; the difference is only the scopes.

### Adding a list screen

1. In `app/src/resources/<name>.ts`: a `Row` **type** (a `type`, not an `interface` — only aliases
   get the implicit index signature that `RelationRecord`, `ListFilters` and `ListRow` need), a
   `<NAME>_LIST_FIELDS` array declared `as const satisfies readonly (keyof XxxRow)[]`, a
   `<NAME>_SORTABLE` list of what the backend accepts in `?ordering=`, a `Filters` type, and a
   three-line `listXxx()` calling `fetchList`.
2. In `app/src/views/<feature>/xxxSource.ts`: `XXX_SOURCE = defineRecordSource(...)` -- the
   fetch, the `FILTER_FIELDS` dict, the sort, and the record / selection actions that close
   over nothing (the trash is `deleteAction(...)`, see *Record actions*) with the
   `extraFields` they read. See *Record sources*.
3. In `app/src/views/<feature>/XxxListView.vue`: `syncUrl` / `pageSize` props (`syncUrl`
   defaults to **false**), then
   `useRecordFilters<XxxFilters>(XXX_SOURCE.filterFields, { syncUrl: props.syncUrl })` —
   EXPLICITLY, because `useFilter` reads the URL unless told not to, and a list in a modal
   would pick up the host page's filters — then a `<ListView :source="XXX_SOURCE">` (see *The
   generic list framework*) given `filters`, `page-size`, `sync-url` and a `storage-key`, with
   an `#empty` block (`components/EmptyState.vue`), one `<Field>` per column, and the pencil
   in `#actions` (a row action closing over the view -- an `emit` -- goes in `:actions`). No filter bar: the container
   draws it. The pencil emits `open`; ListView's `loaded` is re-emitted. Whatever the view
   reads from a row outside a column goes in `extra-fields`, or hiding that column in the cog
   blanks it.
4. In `app/src/pages/<feature>/XxxsPage.vue`: the header, the **New** link, and
   `<RecordBrowser :source="XXX_SOURCE" view-type="list" sync-url search-placeholder="…">`
   holding `<XxxListView @open="..." @loaded="...">` in its `#list` slot, `open` pushing the
   edit route with `route.query`.
5. Three routes in `router/index.ts` with `meta.permissions`, and an entry in `layouts/menu.ts`.

Copy `views/contacts/contactTagSource.ts` + `ContactTagListView.vue` +
`pages/contacts/ContactTagsPage.vue` — the smallest complete example. Wrap permission checks in a `computed`, never a bare `can()` in the template:
`can()` instantiates the store on every evaluation.

### Record sources

Every listed resource declares what its views and its container share ONCE, in
`views/<feature>/xxxSource.ts`: `XXX_SOURCE = defineRecordSource<XxxRow, XxxFilters>({
fetchPage, filterFields, searchKey, domain, sortField, sortOrder, sortable, extraFields,
recordActions, selectionActions })` (`components/records/recordSource.ts`). `<ListView :source>`
and `<CardView :source>` read it in place of `fetch-page`, `sort-*`, `sortable`, `extra-fields`
and `actions` / `menu`; the container reads `filterFields`, `searchKey`, `domain` and
`selectionActions`. `fetchPage` is absent on a chart-only screen (`budgetPositionSource.ts`).
`domain` lives here, not on the view and the container both: two copies of it are a "Select
all" acting beyond the list. A source depending on a record is a function
(`accountMovementSource(accountId)`), and the container reading it is keyed on that record.
`resolveSource` merges them once, at setup: a prop given beside the source WINS (`null`
counting as unsaid), except
`extraFields`, MERGED -- the source's are what its actions read, the view's what its slots read.
Not in a source: the page size (cards and rows page differently), the columns and slots, and a
chart's `fetch-groups`. Copy `views/documents/documentSource.ts` (two views) or
`views/accounting/expenseSource.ts` (selection actions). A list mounted alone (in a form, in a
Dialog) may still pass the props directly.

**Under a container**, a view injects `RECORD_BROWSER` (optional: none, and it runs on its props
as before). The container owns the filter set (`filter`), `syncUrl`, `mode`, the checked ids
(`selection`) and `allSelected` -- they outlive the view, swapped on a switch -- and its word wins
over the view's props (`bindRecordView`). The view reports `setLoading`, `setTotal` (records, so
never from a chart) and lends its `reload` through `attach`, in `onMounted`, detached with its
scope: on a switch the next view mounts before the old one is gone. It still clears the
selection when its request filters change. provide/inject rather than slot props: the page writes the
slot's content, and a parent gets no ref on it. A view reads its filters through
`useRecordFilters(fields, { syncUrl })` -- the container's set under one, its own `useFilter`
otherwise -- so its `#empty` quotes the search the container's bar holds.

**`<RecordBrowser :source :view-type sync-url search-placeholder>`** (`containers/`) is that
container: one `useFilter` over `source.filterFields`, the bar above `<slot :name="viewType">`,
the selection bar and the `source.selectionActions` in its place while anything is checked,
the refused action in its banner, and `defineExpose({ reload })` for the page (after an
upload). A switch of `view-type` empties the selection; `useViewType` drops the page. The page
still listens on the view it puts in each slot (`@open`, `@loaded`): it writes that content.
`ExpensesPage` (one slot), `UsersPage` (list and cards) and `AccountMovementsPage` (list and
chart, keyed on the account) are the models. `mode="selection"` makes it a picker
(`v-model:selection` a value, no selection bar, never the URL); `filter` hands it a set its
caller owns (`containers/DocumentFileManager.vue`, whose folder panel writes invisible keys).

**A view draws NO bar.** `ListView`, `CardView` and `ChartView` have no `#header` slot and no
selection bar: both bars are the container's. A view mounted alone is a view without bars, and
bulk actions need a container. Hence a `selectable` view handed a non-empty selection outside
`selection` mode shows the container's bar with nothing to uncheck: do not.

### The filter bar

`components/filters/MultiRecordFilters.vue` is drawn by `RecordBrowser` above every list: a search box, a **Filters**
button badged with the number of active filters, and a refresh button. The button opens a dialog
holding an ordinary `<Form>` with one `<Field>` per declared filter — which is the whole point of
`FilterType` being a **subset of `Widget`**: a filter form needed nothing added to the form
framework.

A screen declares its filters as data, keyed by the query parameter name — the SAME name in the URL
and in the request, so a link always describes the call behind it:

```ts
const FILTER_FIELDS: FilterFields = {
  search: { type: 'string', label: 'Search', help_text: 'Matches the login or the email.' },
  is_active: { type: 'boolean', label: 'Active', help_text: 'Keep the active accounts.' },
}
const { filters, setFilters, updateFilters, activeFilters } = useFilter<UserFilters>(FILTER_FIELDS)
```

`filters` goes straight to `useResourceList`. `setFilters` replaces the whole set (the dialog's
Apply, so emptying a control drops the filter), `updateFilters` merges a subset (the search box),
and `activeFilters` lists what is on **with `search` excluded** — its box is already on screen, so
counting it in the badge would claim a filter is hidden when it is not.

Two rules worth not rediscovering:

- **`useFilter` reads the URL, `useResourceList` writes it.** Page, page size, ordering and the
  filters share one query string and must be replaced in one `router.replace`; two writers would
  each preserve a stale copy of the other's keys. `useResourceList` then re-hydrates those keys
  from the same query string as RAW STRINGS. `useFilter` therefore hands out a `filterStore`: one
  accessor per declared key whose SETTER runs `parseFilterValue`, so a boolean restored from a
  link as `"false"` — a non-empty string — or a list restored as `"a,b"` is typed again the
  moment it is written, whoever writes it.
- **Every declared key is present in `filters`, holding `null` when unset.** `useResourceList`
  reads `Object.keys(filters)` once, at creation, to know which parameters it owns; a key added
  later would never reach the URL and never be cleared from it.

**Multi-valued filters** mirror the backend's `MultiValue` fields (`core/api/filters.py`):
`type` stays the type of ONE value, and `widget: 'many2many_tags'` makes the filter a list of them
-- over a many2one (its `fetch` / `resolve` reused) or a selection (served from its `choices`).
The state holds stringified items and is `null`, never `[]`, when nothing is picked; the dialog's
form gets `[]`. A list request and the URL join them (`?category=a,b,null`, `normaliseFilters`),
a group-by body keeps the list (`bodyFilters`). `allowNull` + `nullLabel` add an "empty" entry on
a many2one or a selection, whose value is the backend's own token `NULL_FILTER_VALUE = 'null'` --
a string, because `null` already means "unset". OFF by default, unlike the backend's
`allow_null`: never set it on a field declared `allow_null=False` (a 422). Both capabilities are
built in `filterWidgetOptions`, so no widget knows about them. Not for a to-many lookup
(`tags__id`): the backend does not support one yet.

**Invisible filters** (`invisible: true`) are set by a control OUTSIDE the bar -- the folder panel
of the file manager writes `folder` / `folder_tree`. Still declared, so the list owns them in the
URL; but absent from the dialog and the badge, and left alone by its Apply and Clear
(`keptFilterValues`, and `setFilters` skips one it is not handed). A container whose filter set
is written by its caller takes it as a `filter` prop (`DocumentFileManager` creates it and hands
it to its `RecordBrowser`), rather than a per-key prop.

The conversions live in `components/filters/filters.ts`, Vue-free and with a spec, for the same reason
`fields/values.ts` does.

### Adding a form screen

`useResourceForm({ id, defaults, toForm, fetchOne, create, update, remove, notFoundMessage,
onSaved, onDeleted })` holds everything that differs between create and edit, and
`<FormView :form="form" :title="title">` (`components/form/FormView.vue`) everything drawn around
the fields: the load / save / "Saved." / delete banners, the `<Card>` and its skeleton, the Delete / Cancel /
Create-Save row, the delete confirmation, the save label, and emitting `title`. The view only
declares its `<Field>`s, its payloads and the composable's options — it imports no `Card`,
`Message`, `Skeleton`, `Button` or `useConfirm`, and has no CSS for any of that.

`XxxFormView` takes `id: string | null` as a **prop** and passes it as a getter
(`id: () => props.id`): vue-router reuses the page when only the param changes, and the prop
follows. `onSaved` emits `saved(record, mode)` (mode is `'create' | 'edit'`) and `onDeleted` emits
`deleted`; `<FormView>` emits `cancel` (Cancel, and "Back" / "Close" after a failed load) and
`title`, which the view forwards explicitly (`@cancel="emit('cancel')"
@title="emit('title', $event)"`) so the page's `<h1>` — or a Dialog's header — can show it.
`XxxPage` turns those into navigation.

**A save never leaves the form.** On an edit, `useResourceForm` re-seeds `data` from the PATCH
response (the new object is what resets `<Form>`'s baseline) and calls `onLoaded` with it, so a
detached widget re-seeds too; the page's `onSaved` does nothing. On a create, the page
`router.replace`s to the new record's edit route, carrying `route.query` -- `replace`, so Back
skips the blank create form and reaches the list. `form.saved` (`'create' | 'edit' | null`)
drives `<FormView>`'s "Created." / "Saved." banner in `mode="page"`, closable and gone after 3 s
(both reset `form.saved`); it is cleared by the next save and by a move to another record, but
survives the create's redirect. A form in a Dialog
still closes on `saved`: its opener decides.

**Every page form sits in a `<RecordEditor>`** (`containers/RecordEditor.vue`): the page
writes `<RecordEditor :source="XXX_SOURCE" :actions="…" @deleted="backToList"><XxxFormView …
/></RecordEditor>`. The editor draws what surrounds ONE record and is not its form -- the
record actions beside it (the source's `formActions`, then its own `actions`), their runner and
banner, Delete as one of them, the record pager and the breadcrumbs teleported into
`.page__header`, and the leave confirmation. The form lends it its state through
`RECORD_EDITOR` (`components/records/editorContext.ts`): the STORED record, `isNew`, `dirty`,
`saving`, `saved`, its title, and `replace` / `reload` / `setFieldErrors`. `FormView` in
`page` mode outside an editor warns in dev. A singleton (`ProfilePage`, the configurations)
mounts one with no action, for the leave guard alone. A specific editor adds an action whose
work is a Dialog it owns: `containers/UserEditor.vue` ("Change password"). Decisions after a
run and before a navigation live in `containers/recordEditor.ts`, with a spec.

**Leaving a dirty form asks "Discard your changes?"** -- a menu entry, Cancel, Back, the record
pager: the `RecordEditor` calls `composables/useLeaveConfirmation.ts`, which registers
`onBeforeRouteLeave` + `onBeforeRouteUpdate` (the pager reuses the component) and a
`beforeunload` for a reload or a closed tab. Dirty is `<Form>`'s exposed `dirty` OR
`externalDirty`. Two navigations of our own skip it (`confirmsLeave`): the create's redirect
(`isNew` and `saved === 'create'`) and the way out after a delete (`leaving`, set before
`deleted`). The way to /login never asks: the session is over.

`<FormView>` props worth knowing: `mode="dialog"` drops the card for a form inside a `Dialog`;
`skeleton` rows; `create-label` ("Add"). There is no width prop: `.page` has no max-width, and
the RecordEditor lays a page form out as an 80 / 20 grid -- the form, then its actions column,
reserved even when empty so the card never jumps -- stacked into one column under a 75rem
viewport. Other props:
`delete-permission` + `delete-header` + `delete-message` — for a form in a Dialog ONLY (budget
lines and positions, bank accounts), which has no editor: Delete is shown on an edit, when the
composable got a `remove` AND the scope is held, left-aligned in the actions row. Under an
editor it is never drawn: Delete is the source's `formActions` entry; `readonly`; `:cancellable="false"` for a screen with nowhere to go back to;
`on-save` to wrap `form.save`. Slots: `#default({ draft, dirty })`, `#messages` for banners of
the caller's own, `#actions({ dirty, saving, isNew, saveLabel })` to replace the buttons row
(`WebsiteConfigurationPage` is the one user). Save is disabled on an untouched edit, reading
`form.externalDirty` too — what `hasExternalChanges` reports — so an edit confined to a
detached widget still enables it.

A **singleton** record (one row, addressed by alias, no create or delete) passes a constant `id`
(`'current'`, `'me'`), rejects in `create` (unreachable) and sets `:cancellable="false"`; the
re-seed after a save is the composable's, like on every edit.
Copy `views/settings/ProfileView.vue` (`/profile`, `resources/profile.ts` over `/users/me/`,
reached from the user menu, no permission needed); `WebsiteConfigurationPage` is the larger one.

A form with **no record** (an action: change a password) is the create branch of
`useResourceForm` with a constant `id: () => null` and an unreachable `update`, inside
`<FormView mode="dialog">` -- that is what brings the banners and the 422 routing for free.
`views/settings/ProfilePasswordView.vue` (own password, `POST /users/me/password/`) and
`UserPasswordView.vue` (`POST /users/{id}/password/`, scope `totem.user.password` -- NOT implied
by `totem.user.update`) are the two; kept apart on purpose, so the current-password field cannot
vanish on the wrong screen. A check `<Form>` cannot express (a `pattern`, a confirmation) runs in
the view's `on-save` and is written to `form.fieldErrors` as a new object.

Payloads are built **key by key** in local `createPayload(values)` / `updatePayload(changed)`
helpers — never by copying the draft. See *the PATCH asymmetry* below for why that is not
pedantry. Deletes go through `useConfirm()` — inside `<FormView>` for a form — and the dialog is
mounted once in `AdminLayout`. A list row's trash is a record action,
`deleteAction({ permission, header, message: (row) => …, remove: (row) => deleteXxx(row.id) })`
in `<ListView :actions>`: the confirmation, the request, the refusal in ListView's banner and
the reload are ListView's. `<DeleteButton>` (`components/list/`) remains for a trash outside a
`<ListView>` -- the one user is `DocumentTagCategoryTreeView`.

`<Form>` works on a **copy** of `data`, keeps a baseline, and emits `save: [values, changed]` — a
create sends `values`, an update sends `changed`. It watches `props.data` on identity, never
deeply. Slots: `#default({ draft, dirty })` for the fields and `#actions({ invalid, dirty })` for
the buttons (submit is `:disabled="!isNew && !dirty"`). Fields declare themselves through
`provide`/`inject`; `Form.vue` cannot discover them any other way, they live in its slot.

### Record actions

`components/actions/actions.ts` declares an action ONCE for every component that draws and runs
it: a card's "⋮" menu (`<CardView :menu>`), a list row's buttons (`<ListView :actions>`, after
the `#actions` slot, `secondary` unless told otherwise) and the column of buttons beside a form
(`RecordEditor`); a selection action runs in `RecordBrowser`'s selection bar. A
`RecordAction<R>` has a `key`, `label`, `icon` (`pi pi-…`), `severity`, `permission`,
`condition(record)`, `confirm` (a `Confirmation` `{header, message, accept?, danger?}`, or a
function of the records when it quotes them), `multi`, `reload`, `removes` and
`run(records)`. `visibleActions` decides what shows. `deleteAction()` builds THE delete of a
row, a card and a form alike: it says `removes`, which a list or a grid reads as a reload and
a `RecordEditor` as "leave the record" (`deleted`).

**Declared once, listed per place.** A source declares each action as a constant, then lists
where it shows: `recordActions` (a row, a card), `selectionActions` (several records) and
`formActions` (one record's form) -- three lists, free to differ, the same constant in several
(`DELETE` in both `recordActions` and `formActions`). `forRecord(BULK, { condition, reread,
confirm? })` adapts a selection action to one record: `{ id: [record.id] }`, the condition a
selection cannot have, the record read again for the form to re-seed from, and a confirmation
said of one (`expenseSource.ts`'s Confirm and Reset). An action closing over a NAVIGATION is
the page's, handed to the editor's `actions` (`AccountPage`'s Movements, `BudgetPage`'s Chart).

- **`run` always receives an ARRAY** -- `[record]` from a form or a card, the selection from a
  list -- so one declaration serves all three. **`multi` is OFF by default**: an action is offered
  on several records only when it says so, and then only if EVERY record passes `condition`.
- **After a run**: a record resolved by `run` is the stored record after it -- a form re-seeds
  from it through `replace` (no request, no skeleton), a card grid reloads its page.
  Otherwise nothing is refreshed unless the action sets `reload` (OFF by default: an action that
  opens a Dialog changed nothing) or `removes` (`afterRun`, `containers/recordEditor.ts`).
- **On a form, `condition` reads the RecordEditor's record**, the STORED record as last loaded or saved,
  WHOLE -- not the draft, so an unsaved edit neither offers nor hides an action, and a key with
  no `<Field>` (`state`) is still there: a detail GET sends no `?fields=` and returns every key.
  Hence no `extra-fields` on a form. The buttons are disabled while the form is dirty (an action
  acts on what is stored, and its reload would discard the edit) and absent on a create form.
- `useActionRunner` holds what surrounds a run: the confirm, the busy `running` key, the refusal
  in `error`, ONE run at a time. `ListView`, `CardView`, `RecordBrowser` and `RecordEditor` read its
  outcome; a view never calls it itself. All of them pass `labelOf`, and the banner NAMES the
  fields of a refusal keyed by field -- one sentence per distinct message (`Name, Date:
  Required to confirm the expense.`), by the table's column headers (ListView lends them to
  `RecordBrowser` through `RecordViewHandle.labelOf`), else the API name humanized. The
  RecordEditor ALSO puts each message on its field: the field may sit in a tab not open.
- `formActions` and the editor's `actions` are `ActionEntry<object>[]`: `object`, because the
  form holds the DETAIL, and a detail declared as an `interface` has no index signature and is
  not a `Record<string, unknown>`; `condition` / `run` are declared as METHODS, whose
  parameters TypeScript checks bivariantly.
- An action whose work is a Dialog belongs to a specific container that owns the Dialog, and
  its `run` waits on it -- `UserEditor`'s "Change password", the file manager's Move; closed
  without a save, it throws `ActionCancelled` and is skipped. A form view declares no action.

**Selection actions** are the other kind: `SelectionAction`, the cog of the bar `RecordBrowser`
draws IN PLACE OF its filter bar while anything is checked in a `selectable` view --
`components/actions/SelectionBar.vue`: a counter whose ✕ clears the selection, a "Select all N"
taking the WHOLE query (not the pages seen), and the cog. Declared as the source's
`selectionActions` (`SelectionEntry<F>[]`, separators allowed). Its `run` is handed a FILTER of
the list's own type `F`, never records: the records of a page never shown were never loaded. The
filter is built by `selectionFilter` (`actions/selectionBar.ts`) from the list's criteria: its
`domain` ALWAYS, then either the picked ids (`{ ...domain, id: [...] }`) or, on "Select all",
`requestFilters()` -- exactly what the list's requests carry: domain, search, Filters dialog,
whether typed or restored from the URL. Hence no `condition` (the backend refuses the set, the
422 lands in the container's banner) and no answered record; `permission`, `confirm` and `reload` as
above. The filter is what the backend's bulk routes take (`POST /expenses/confirm/` reads
`ExpenseFilterSchema`): send it through `bodyFilters`. Those routes refuse an EMPTY filter (it
would be every record), so an unfiltered "Select all" gets a 422 by design. The selection is
cleared after a successful run, whenever the request filters change under it (a Back), and on a
switch of view. The menu's `<Menu>` lives in the container, never in the bar.

**A selection action that needs a Dialog** -- the documents' bulk Move, which asks for the
destination -- cannot live in the source: a source is data, with no Dialog to open. The
container with behaviour of its own adds it (`DocumentFileManager` hands `RecordBrowser`
`{ ...DOCUMENT_SOURCE, selectionActions: [MOVE] }` and makes the views `selectable`), and owns
the Dialog. Its `run` returns a promise settled by the Dialog: resolved by the form's `saved`,
rejected with `ActionCancelled` (`actions/actions.ts`) on Cancel, Escape or the cross -- which
the runner reads as SKIPPED: no refusal, and the selection kept. The form is a no-record form
(`views/documents/DocumentMoveView.vue`), handed the selection's filter; the backend's refusal
of an empty selection comes keyed `filters`, a key no field of it carries, so it is moved to
the banner.

### Previous / next on a form opened from a list

Every routed edit form shows `3 / 10 ‹ ›` on the page title's line when it was opened
from a list or card view, walking that page's records and wrapping at both ends. No screen opts
in: the routed `ListView` / `CardView` (the one owning the URL, never a Dialog or selection
mode) publishes its displayed ids through `usePublishedRecordSet`; the router's `afterEach`
stamps them onto the form's history entry when the navigation left that list's path for one of
those ids; the `RecordEditor` teleports `form/RecordPager.vue` into the page's `.page__header`
(found in `onMounted`; no header, no buttons), which navigates with
`router.replace` (Back still reaches the list); an edit in progress is the leave guard's
business, below. The set carries a per-load `BOOT_ID`, so a typed
URL or an F5 shows no buttons. The rules live in `components/recordSet.ts`. A form route must
name its param `:id` for this to apply.

### Breadcrumbs on a page with several origins

A page reached from more than one place -- a budget's chart (from the budgets list or from that
budget's form), an account's movements (accounts list, account form, a budget's balance) -- draws
`<Breadcrumbs :fallback="…" current="Chart" />` (`components/Breadcrumbs.vue`) above its header
instead of a hard-coded "← Back" link. The ORIGIN page hands the trail over on its push:
`router.push({ …, state: crumbState(chain) })`, `chain` being its WHOLE path, itself included
(`[{ label: 'Budgets', to: route.fullPath }]` from a list; the list, then the record, from a
form) -- never an extension of its own trail, so it cannot grow without end. `to` is a
`fullPath`, so the list's crumb restores its page, sort and filters. The trail lives in the
destination's `history.state` (`components/breadcrumbs.ts`): `router.replace` merges
`history.state`, so the destination's own filter writes keep it, and so does an F5 -- no
`BOOT_ID` here, the path stays true. No state (a typed URL, the menu) draws `fallback`. Opt-in
per page; a view never draws one.

**Every routed edit form opened from its list draws one too, with nothing to opt into**: the
router's `afterEach` stamps the trail under the record pager's own condition (the list it was
opened from published that id), and the `RecordEditor` teleports a fallback-less
`<Breadcrumbs>` into `.page__header`, lifted onto a row above the title by CSS `order`. The list's
crumb is what that list page's own `<Breadcrumbs>` published (`publishCrumbs`: a movement opened
from an account's movements reads `Accounts / BANK / Movements / …`), else its `meta.title` --
so a list route needs a `meta.title`. A list page may also publish its trail itself, with no
`<Breadcrumbs>` drawn: `DocumentsPage` publishes the folder picked in the panel
(`folderSteps` / `folderCrumbs`, `views/documents/documentFolderTree.ts`), so a document reads
`Documents / Invoices / 2026 / …`, each folder leading back to its content -- guarded on its own
path, since on the way to the form `route` already points at the form. A crumb clicked carries the trail before it, so the form
reached from `Budgets / Budget X / Chart` still reads `Budgets / Budget X`. A typed URL, a
create form or a Dialog draws none.

## The generic form framework

### Where field types are registered — two places, both in `form/fields/`

1. The `Widget` union in `types.ts`: `string`, `boolean`, `boolean_toggle`, `text`, `integer`,
   `float`, `monetary`, `selection`, `selection_toggle`, `date`, `datetime`, `color`, `many2one`, `many2many_tags`, `media_image`, `html`, `password`, `file_viewer`.
2. The `WIDGETS: Record<Widget, Component>` map in `Field.vue` — *"the one and only widget →
   component registry"*. The `Record<Widget, …>` type is deliberate: adding a member to the union
   without its component becomes a compile error rather than a blank field at runtime. An unknown
   widget at runtime renders an error `<Message>` in place instead of blanking the page.

`Field.vue` is the **only** bridge to the form context. A widget itself is an ordinary `v-model`
component — `defineProps<WidgetProps>()`, `emit('update:modelValue', …)`, injecting nothing — which
keeps it usable standalone, outside a `<Form>`.

### Adding a field widget

1. Add the name to `Widget` in `types.ts`, and document any new keys on `FieldOptions` (which is
   free-form `[key: string]: unknown` on purpose: that is the extension point, not a fixed schema).
2. Put every non-trivial decision in a sibling **Vue-free** `.ts` (`values.ts`, `many2one.ts`,
   `many2many.ts`, `html.ts`, `fieldSwitch.ts`) with a `.spec.ts` next to it. Tests run in
   `environment: 'node'`, so such a module must not import Vue, PrimeVue or TipTap — that is
   exactly why the extension list was split out into `htmlExtensions.ts`.
3. Write `XxxField.vue` wrapped in `FieldWrapper` (label, `*`, help, error), with `useId()` for the
   `input-id`. When there is no single focusable element (`ColorIntegerField`, `BooleanField`), omit
   `input-id` and use `v-slot="{ labelId }"` with `role="radiogroup"` + `aria-labelledby`.
   `CharField.vue` is the canonical minimal example.
4. Register it in `Field.vue`'s `WIDGETS`.
5. Exercise it on `/form-demo` (`pages/FormDemoPage.vue`, `auth: 'none'`, absent from the menu),
   which runs the whole framework with no backend and no session.

### Invariants every widget must hold

- **An empty scalar field is `null`** — never `''`, never `NaN`, never `undefined`, and for `html`
  never the `"<p></p>"` ProseMirror serialises an untouched document as. A list-valued field is
  empty at `[]`, never `null`.
- **A list-valued widget never mutates its value in place; it emits a new array.** `Form.vue` keeps
  its baseline as a shallow copy, so an in-place `push` would edit the baseline too and the field
  would read as permanently untouched.
- `isEmpty` in `values.ts` is the definition of empty: `false` and `0` are *filled* values. Never
  use a truthiness test — that is the classic `required` bug.
- `sameFieldValue` compares lists as **sets**: a many-to-many has no order, the backend accepts the
  ids in any, and the widget rebuilds the array on every pick.

`file_viewer` is display only: its value is a file's URL, it never emits, and
`options.mimetypeField` names the sibling key holding the type (the URL's extension is a fallback,
unreliable on a signed private URL). Its PDF viewer is lazy INSIDE `FileViewer`, and fetches
nothing until it has a width -- a non-lazy TabPanel mounts it hidden.

Static imports only, with one deliberate exception: `html` is `defineAsyncComponent`, because
TipTap and prosemirror are ~130 kB gzipped and `router/index.ts` imports every view statically — a
static import would put a rich-text editor in the login page's entry chunk. It is safe only because
`Field.vue`'s `register()` is synchronous.

**A form-aware widget** is the one exception to "`Field.vue` is the only bridge":
`form/widget/ContactCompanyLookupName.vue` injects `useFormContext()` itself, because a register
pick fills OTHER keys (VAT, address, country). It registers its own key the way `Field.vue` does
and writes every other one through the context's `set()` -- the contract is unchanged, and the
draft keeps dirty tracking, re-seeding and the 422 routing. Reach for it only when a pick must
write sibling keys; a value that is not a `FieldValue` is still a detached widget.

`FieldSwitch` is adjacent but **not** a widget: it picks between mutually exclusive fields (`page`
vs `link` on a website menu) when the backend stores no discriminator. It is purely visual, its
value is not data, and it registers no key.

**Field layout** is two components of the same kind, purely visual, registering nothing --
`<Field>` reaches `<Form>` through inject, across any wrapper. `<FormColumns :columns="2">` lays
its DIRECT children in equal columns, filled row by row; `<FieldGroup title="…">` stacks its
fields as ONE such cell. Bare `<Field>`s in `<FormColumns>` read across (`BudgetFormView`:
account | active, then user); a `<FieldGroup>` per column reads down (`UserFormView`: first name
over last name, beside the language). The columns collapse on the width of the FORM -- a
container query, 36rem -- not of the viewport: the same form sits in an 80 % card or a 32rem
Dialog. Never a per-view `1fr 1fr` grid again; never a layout key on `<Field>`, which would
teach `<Form>` about layout.

## The generic list framework

`components/list/` is `<Form>`'s counterpart for tables, and every `XxxListView` is built on it.
`/form-demo` also runs it against an in-memory store, with no backend and no session.

```vue
<ListView :source="CONTACT_SOURCE" :filters="filters" storage-key="contacts" :sync-url="syncUrl">
  <Field name="email" label="Email" sortable :width="30" />
  <Field name="tags" widget="many2many_tags" label="Tags" :default-display="false" />
  <Field name="last_name" label="Name" :fields="['first_name', 'last_name']" sortable>
    <template #default="{ row }">{{ displayName(row) }}</template>
  </Field>
  <template #actions="{ row }"><Button icon="pi pi-pencil" ... /></template>
</ListView>
```

- **A list `<Field>` renders nothing.** It registers a getter through `LIST_CONTEXT` and
  `ListView` renders every `<Column>` itself. PrimeVue only finds a `<Column>` that is a direct
  child of the `DataTable` (or under a keyed vnode), and only a declared column can be hidden or
  reordered by the user.
- **The declarations are rendered by `FieldDeclarations.vue`, never inline in `ListView`'s
  template.** Inline, the slot re-ran on every `ListView` render, and a `<Field>` given an object
  naming a binding (`:options="{ relationDisplay: displayAccount }"`, which the compiler cannot
  hoist) got new props each time -- new declarations, new render, new props: the budgets list
  rendered 200 times on mount. Forwarded as a stable slot, it re-runs only when what the fields
  themselves read changes. Declare such an object ONCE in the script all the same
  (`const CONTACT = { relationDisplay: displayContact }`): a hot reload of ListView forces every
  child to update, and an inline one then loops ("Maximum recursive updates").
- **The first request leaves in `onMounted`** (`useResourceList({ immediate: false })`): the
  `<Field>`s register during `ListView`'s first render, after its setup, and the request must
  already carry their `?fields=`.
- **`?fields=` is computed** -- `id`, plus the `fields` of every visible column (default
  `[name]`), plus `sequence` when reorderable -- and passed as `ListQuery.fields`, which overrides
  the resource's `XXX_LIST_FIELDS` in `fetchList`. Ticking a column reloads the SAME page; a mere
  reorder fetches nothing. A row type is therefore optimistic: a hidden column's key is absent,
  and every cell reads `undefined` as empty.
- **The column choice** (ticked, ordered) lives in `localStorage` under
  `totem.list.<storageKey>`, by NAME. `columns.ts` merges it with the declarations: an unknown
  name is dropped, a new column is appended with its `defaultDisplay`, and the last visible
  column cannot be unticked.
- **The column menu's Popover sits OUTSIDE the `DataTable`**; the header holds a bare cog.
  PrimeVue renders a `#header` slot through `<component :is>`, so whatever lives there is
  remounted on every table render -- the menu used to close under each click. Every `<Column>`
  also carries a `column-key` for the same family of reason.
- `sortable` on a `<Field>` is granted only when `ListView`'s `sortable` whitelist holds the name.
- **The loading mask waits 300 ms** (`delayedFlag.ts`). Shown at once, it greyed the table on every
  sort and page and made the lists feel slower than the hand-wired ones, which had none.
- A `<Field>` slot is handed a generic `ListRow`, so a view casts it once through a local helper
  (`function account(row: ListRow): AccountRow`) before calling a resource's formatter. A slot
  drawing a number sets `align="end"`: the slot aligns its cell, the header is ListView's.
- `resequence` enables row drag: one page of `MAX_PAGE_SIZE`, `sequenceField` order, no header
  sort, drops chained through `resequence.ts`. `resequence-paged` (off by default) keeps the
  paginator instead and calls `resequence(ids, offset)` with the page's first row index, for a
  route taking the backend's `{ids, offset}` body (`DocumentTagListView`); a row then moves
  within its page only.
- `mode="selection"` adds checkboxes; `selection.ts` keeps a `Map` across pages and the ids come
  back through `v-model:selection` (plus `selection-rows`, to label m2m chips). `syncUrl` is
  ignored in that mode.
- **`domain`** (on `<ListView>`, `<CardView>` and `useResourceList`) is what the screen fixes and
  the user cannot change -- Odoo's action domain: the account of an account's movements. Merged
  LAST over `filters` in every request, never read from nor written to the URL, and carried by
  every selection action. NEVER force a filter inside a `fetchPage` closure again: hidden there,
  it is missing from a "Select all", which then acts beyond the list. A closure is still right
  for a PATH segment (`listBudgetLines(props.budgetId, …)`).
- `selectable` adds the same checkbox column to a list still in display mode (`syncUrl` kept):
  while a row is checked, the CONTAINER's selection bar replaces its filter bar and runs the
  source's `selectionActions` -- see *Record actions*. OFF by default.

`options.styling` (`code` for an identifier, `sentinel` for a stand-in word) and
`options.placeholder` (what an EMPTY cell says instead of the dash, as a sentinel) are applied by
`Cell.vue` around any widget AND a column's own slot -- an IBAN formatted in a slot needs no CSS.
`monetary` takes an optional `currencyField` -- without it, list cell and form field alike use
`systemStore`'s `defaultCurrency` (`monetaryCurrency`) -- and `colorSign`.

A cell is not a form widget: it edits nothing and gets the whole row, hence its own registry.
`Cell.vue` owns the skeleton and the emptiness check (`isBlankCell` -- `false` and `0` are
values); formatting lives in `fields/cells.ts`. A one-off cell is the `<Field>`'s slot; a
reusable specific one goes in `list/widgets/` (none yet, the folder does not exist).

## The generic card view

`components/card/` draws the same server-side records as `<ListView>` as a grid of PrimeVue
`<Card>`s, under a `primevue/paginator`. Same props (`fetch-page`, `filters`, `sort-field`,
`page-size` -- 12 by default --, `paginator`, `sync-url`, `mode`, `v-model:selection`,
`extra-fields`, `source`), no bar of its own either, the same `loaded` and `selection-rows`. The card's slots are `#cover` (PrimeVue's `header`), `#title`, `#subtitle`,
`#content`, `#footer`, each handed `{ data }`.

```vue
<CardView :source="DOC_SOURCE" :filters="filters" :extra-fields="['state']" @click="open">
  <template #title><Field name="name" /></template>
  <template #content><Field name="summary" widget="text" :options="{ truncate: 200 }" /></template>
  <template #footer="{ data }">
    <Field name="tags" widget="many2many_tags" />
    <Tag v-if="data.state === 'published'" value="Published" />
  </template>
</CardView>
```

- **A card `<Field>` RENDERS** (`card/Field.vue`), unlike a list one: it sits in a per-record slot
  among the view's own markup. It still declares its keys through `CARD_CONTEXT`.
- **`?fields=` comes from the skeleton cards.** The first render draws placeholder records; every
  `<Field>` mounted there declares its keys, and the first request leaves in `onMounted` with them.
  The set is then FROZEN -- following fields that mount card by card would reload under the user.
  So a `<Field>` behind a `v-if` on the record, and any key a slot reads itself
  (`data.state`), go in `extra-fields`; in dev the former warns once.
- **The checkbox and the "⋮" sit over the cover** when the view gives a `#cover`, around the
  title otherwise -- one `CardControls.vue` drawn in either spot. The checkbox is drawn in
  `mode="selection"` (a click toggles the card) and on a `selectable` grid (a click still opens
  it, and the container's selection bar replaces its filter bar -- see *Record actions*).
- **`menu`** is an `ActionEntry[]` -- record actions, see *Record actions* -- plus
  `{ separator: true }`: one popup `<Menu>` for every card, built per record by `cardMenuItems`
  over `visibleActions`, which also drops orphaned separators. A card whose entries are all
  hidden has no "⋮". The page reloads after a run that answered a record or set `reload`.
- **`@click`** is a PROP (`onClick`), so CardView knows a listener exists: only then is a card a
  `role="button"`. A click landing on a button, link, input or the menu is left to it
  (`isInteractiveTarget`) -- a footer button needs no `.stop`. In selection mode a card click
  toggles the record, through `list/selection.ts`.
- Card fields are their own registry, but read through `list/fields/cells.ts` (re-exported by
  `card/fields/cardFields.ts`): a value must display the same in a row and on a card. Only the
  card-specific `truncateText` (`options.truncate`, cut at a word) lives there.

## The generic chart view

`components/chart/` is `<ListView>`'s counterpart for `POST <resource>/group-by/` (the backend's
`read_group`): the view declares `<Field type="dimension|measure">`s, `ChartView` draws them.

```vue
<ChartView :fetch-groups="fetchGroups" :filters="filters" :default-dimensions="['date_month']"
           :default-measures="['amount_sum']" default-type="bar" storage-key="account-movements"
           :sync-url="syncUrl">
  <Field name="date_month" type="dimension" widget="date" :options="{ period: 'month' }" sortable />
  <Field name="amount_sum" type="measure" label="Balance" sortable />
</ChartView>
```

- **Every dimension is joined into ONE X-axis label** (`Rent / Sep 2026`); each measure is a
  series. Splitting a dimension into series would make the legend depend on the data.
- **The two tag dropdowns keep the click order** -- PrimeVue's MultiSelect appends a pick -- which
  is why "select all" is off. The last chip cannot be removed: a group-by needs one of each.
- **The choice lives in `localStorage`** under `totem.chart.<storageKey>` and is re-checked against
  the declarations by `prefs.ts`: an undeclared name, a 4th dimension or an ordering on something
  not picked would each be a 422.
- **`?view_type=list|chart` is owned by the PAGE**, through the router-free `ViewSwitcher`, and
  the view is mounted with `v-if` from the route. Both views of a resource share ONE filter
  source (`views/accounting/accountMovementSource.ts`) under one `RecordBrowser`, so a switch
  keeps the filters and the bar.
- `useResourceGroups` writes only the filter keys to the URL and preserves the rest (`view_type`,
  the list's `page`). It exposes `shown`, the selection the groups answer: labels are built from
  it, not from the dropdowns, which run ahead while a request is in flight.
- Colours are read from the theme's CSS variables (`CHART_COLOR_VARIABLES`), never a hex.
- `primevue/chart` imports `chart.js/auto` dynamically: chart.js is a lazy chunk of its own.

## The API and its error contract

`app/src/api/client.ts` — `apiFetch`, `postJson`, `patchJson`, `apiDelete`, `ApiError`,
`NON_FIELD = '__all__'`; base `/api/v1`.

- **Every path keeps its trailing slash.** The backend requires it.
- `Content-Type: application/json` is set only for a *string* body, so a `FormData` body keeps the
  browser's multipart boundary.
- `ApiError.fields` carries per-field messages from a 422, keyed by the **public** API name
  (`login`, never the ORM's `username`). Errors with no field land under `NON_FIELD` and are shown
  by the parent's banner, not by `<Form>`.
- **The session is kept alive here**: an access token within 30 s of its expiry is rotated
  before the request, and a 401 gets one rotation and one retry. A second 401, or a refused
  rotation, surfaces to the caller. See *Auth and permissions*.

`app/src/api/list.ts` — `Page<T>` (`{count, next, previous, results}`), `ListQuery`, the parameter
names (`page`, `page_size`, `ordering`, `fields`), `MAX_PAGE_SIZE = 199` (the schema says
`exclusiveMaximum: 200`), `readListQuery` for URL restore, `fetchAllPages` (capped at 10 pages).
`next` is only *tested*, never dereferenced: it is an absolute URL and `apiFetch` prefixes
`/api/v1`.

**The PATCH asymmetry — read `app/src/resources/users.ts` before touching any update payload.**
The backend deserialises with `exclude_unset=True`: an omitted key is left untouched, an explicit
`null` is written. So echoing a field back is *not* a no-op. On users specifically, echoing `roles`
wipes them, and merely *mentioning* `user_type` fires `user_change_rights` and invalidates the
account's tokens — signing the user out. Never build a PATCH body by copying the draft; send
`changed`, which is what `<Form>` emits for exactly this reason.

List responses are serialised with `exclude_unset=True` too: only the keys named in `?fields=` come
back. That is why `LIST_FIELDS` uses `satisfies` — a typo becomes a compile error instead of a
silently missing column.

Wire keys stay **snake_case** (`first_name`, `date_published`, `new_window`) and are never renamed
client-side. Per-resource type naming: `XxxRow`, `XxxDetail`, `XxxRef`, `XxxFilters`,
`XxxCreatePayload`, `XxxUpdatePayload = Partial<XxxCreatePayload>`.

## Auth and permissions

The backend's own JWT endpoints, `POST /api/v1/auth/token/` (`{username, password}`),
`/token/refresh/` and `/token/revoke/` (`{refresh_token}`) — no `client_id`, no `grant_type`. The
pair is an access JWT (15 min by default) and a refresh token (14 days) that is **single use**:
presenting a spent one is a replay, and the backend revokes the whole session. The pair lives in
`localStorage` entirely behind `auth/tokenStorage.ts`, which notifies `onTokensChange` subscribers
on every write — this tab's or, through the `storage` event, another one's. `tokenApi.ts` uses
plain `fetch` rather than the API client on purpose, so a failed login or refresh cannot recurse
into the refresh logic. Every refusal is a 401 with no reason given (an enumeration oracle
otherwise).

**Never call `exchangeRefreshToken` directly — go through `refreshSession(spent)`** in
`auth/refresh.ts`. It shares one in-flight rotation per tab, runs under a Web Lock
(`navigator.locks`) across tabs, and re-reads storage inside the lock to ADOPT a pair another tab
already rotated instead of replaying the spent token. A 4xx clears the tokens; a network error or
5xx keeps them and rethrows. `apiFetch` calls it; `AdminLayout` watches `isAuthenticated` and
sends the user to `/login` when the session ends under a mounted page.

Holding a token is not the same as having a session: the guard calls `ensureSession()`, which
validates the session against `GET /api/v1/users/me/` once per session. A 401 there means a silent
logout; a network error or 5xx is rethrown and must **not** log the user out.

**Permissions are the token's scopes** (`totem.contact.read`, `totem.user.update`, …), read from
the token response at login and at every rotation, and exposed by `auth/permissions.ts` (`can`, `canAny`, `canAll`). They act
in two places, both purely cosmetic: `layouts/menu.ts` hides entries whose permission is missing
(and drops a section left empty), and the guard sends an authenticated-but-unauthorised user to
`/403` rather than `/login`, which would be a dead end.

**This is not a security boundary** — the backend checks the same scopes on every request. The
backend recomputes the scopes from the live roles on every rotation, so a role change shows up
within one access token lifetime, without a re-login.

Dev credentials: `admin` / `admin`.

## Configuration: build time vs runtime

**Every `VITE_*` variable is inlined into the bundle at build time.** They are not runtime
configuration and not secrets. One image serves every tenant, so nothing tenant-specific (slug,
branding, feature flags) may ever live there — it would be frozen for all domains. Such values
must come from the backend at runtime.

`default.env` holds the committed dev defaults; `.env` is gitignored. `app/env.d.ts` declares the
only variable the bundle reads: `VITE_APP_TITLE`.

`base` is `/tabou/`, a name inherited from another project, and it is **frozen at build time**
(Vite rewrites every asset URL) — which is why it is a build arg in `docker-compose.yml` and not
an environment variable. `/tabou/diagnostic` prints the prefix actually baked in.

In production `totem-proxy` serves this app under `/tabou/` on the tenant domain and routes every
other path to the tenant backend — hence relative URLs and no CORS. The dev server reproduces that
same-origin arrangement itself: `/api`, `/admin`, `/static` → `totem-backend:8000`, and
`/media` → `totem-backend-nginx:80`. That last one is not a typo: Django's only `/media/` route
refuses any URL without a `signature` param and answers with an HTML 403, so proxying an
`<img src="/media/public/…">` to Django just breaks, with nothing useful in the console.

The nginx container's name and port (`totem-frontend`, `3006`) are a **contract** with
`totem-proxy`'s `domain` table. Renaming either breaks tenant routing.

## Testing

Vitest, configured inline in `app/vite.config.ts`: `environment: 'node'`,
`include: ['src/**/*.spec.ts']`. **No jsdom, no `@vue/test-utils`, no component mounting** — and
that is a design constraint, not a gap. Every treacherous piece of logic is deliberately extracted
into a Vue-free `.ts` module so it can be tested without a DOM:

| Component                      | Its testable logic      |
| ------------------------------ | ----------------------- |
| `ManyToOneField.vue`           | `many2one.ts`           |
| `ManyToManyTagsField.vue`      | `many2many.ts`          |
| `HtmlField.vue`                | `html.ts`               |
| `PasswordField.vue`            | `password.ts`           |
| `BooleanToggleField.vue`       | `booleanToggle.ts`      |
| `SelectionToggleField.vue`     | `selectionToggle.ts`    |
| `FieldSwitch.vue`              | `fieldSwitch.ts`        |
| `UserRolesSelectionWidget.vue` | `userRolesSelection.ts` |
| `ContactCompanyLookupName.vue` | `contactCompanyLookup.ts` |
| `MultiRecordFilters.vue`       | `filters/filters.ts`    |
| `UploadButton.vue`             | `upload/upload.ts`      |
| `ColorTag.vue`                 | `colors.ts`             |
| `EmptyState.vue`               | `emptyState.ts`         |
| `FileViewer.vue`               | `file/fileViewer.ts`    |
| `PdfViewer.vue`                | `file/pdfViewer.ts`     |
| every field                    | `fields/values.ts`      |
| `ListView.vue`                 | `list/columns.ts`, `list/selection.ts`, `list/resequence.ts`, `list/delayedFlag.ts` |
| every list cell                | `list/fields/cells.ts`  |
| `MonetaryField` / `MonetaryCell` | `resources/currencies.ts` |
| `ChartView.vue`                | `chart/prefs.ts`, `chart/series.ts`, `chart/fields/labels.ts`, `api/groupBy.ts` |
| `ViewSwitcher.vue`             | `viewSwitcher.ts`       |
| `DocumentFileManager.vue`, `DocumentFolderTreeView.vue` | `views/documents/documentFolderTree.ts` |
| `RecordPager.vue`              | `recordSet.ts`          |
| `Breadcrumbs.vue`              | `breadcrumbs.ts`        |
| `CardView.vue`                 | `card/cardView.ts`      |
| every record action            | `actions/actions.ts`, `composables/useActionRunner.ts` |
| `SelectionBar.vue`             | `actions/selectionBar.ts` |
| `:source` on ListView / CardView | `records/recordSource.ts` |
| `RECORD_BROWSER` in ListView / CardView / ChartView | `records/context.ts` |
| `RecordBrowser.vue`            | `containers/recordBrowser.ts` |
| `RecordEditor.vue`             | `containers/recordEditor.ts` (+ `forRecord` in `actions/actions.ts`) |
| every card field               | `card/fields/cardFields.ts` (+ `list/fields/cells.ts`) |

Follow that split for anything new: if a bug would stay invisible until a user hits it, its logic
belongs in a sibling `.ts` with a `.spec.ts`. Specs sit next to their module and import it
relatively (`from './list'`); no `beforeEach` fetch mocking anywhere.

Behaviours already covered and worth not regressing: out-of-order list responses are discarded (the
older one losing the race must not contradict the sort arrow); a `?page=` past the last page answers
404 and falls back to page 1; the URL is read *before* the state is created, so F5 costs one
request; and the URL is written with `router.replace`, never `push`, so sorting does not fill the
history.

## Style

`<script setup lang="ts">` everywhere; no class components, no Options API. Single quotes in TS,
**double quotes in templates**, no semicolons, 2-space indent, ~100 columns, trailing commas in
multiline literals. Explicit return types on every function, including `: void`.

Imports in three groups separated by blank lines: third-party (`primevue/*`, then `vue` /
`vue-router`), then `@/…` (the alias for `app/src`), then relative `./` siblings. Anything crossing
a folder boundary uses `@/`; siblings inside `form/fields/` are relative. `verbatimModuleSyntax`
and `isolatedModules` are on, so `import type` / inline `type` specifiers are **mandatory** for
type-only imports.

Naming: `PascalCase.vue` for components, `camelCase.ts` for modules, `XxxPage.vue` for what the
router mounts (plural for a list page, singular for its create/edit page, like the route names),
`XxxListView.vue` / `XxxFormView.vue` for the reusable views, `XxxField.vue` for a registry widget,
`XxxWidget.vue` for a detached one. `SCREAMING_SNAKE` for module-level constants. Template props
are kebab-case (`:model-value`, `:save-label`, `data-key`) even though the TS side is camelCase.

TypeScript is strict, with `noUnusedLocals` and `noUnusedParameters` — a dead local fails the
build, not just the review.

Comment style, and it is distinctive: emphasis is written in CAPS (`NEVER`, `ONLY`, `INVARIANT`),
and em-dashes are written `--`.

### CSS

Plain CSS — **no SCSS, no Tailwind, no CSS modules**. One global stylesheet, `src/styles/main.css`,
imported from `main.ts`, holding **app chrome only** (`:root` variables, topbar, sidebar, content,
`.page__*`, a few utilities), sectioned by banner comments. Everything else is `<style scoped>` in
the SFC; `HtmlField.vue` is the only unscoped one, because it styles ProseMirror-owned DOM.

Class names are BEM-ish with a double underscore: `.page__header`, `.form__fields`,
`.field__required`, `.colors__swatch--selected`.

**Never a raw hex value.** The palette is written once, in `plugins/theme.ts`: a `TotemPreset`
derived from Aura whose `primary` scale pins the identity's greens (Menthe 100, Pousse 400, Totem
600 = the light-mode action colour, Forêt 800, Humus 950) and whose light surfaces are warm Papier
tones; dark mode keeps Aura's neutral zinc. Everything else reads it: colours come from
PrimeVue variables (`--p-surface-*`, `--p-primary-color`, `--p-red-500`, `--p-content-border-color`)
plus app-level aliases defined once
in `main.css` (`--app-bg`, `--app-panel`, `--app-border`, `--app-text`, `--app-muted`,
`--app-inset`, `--app-mark-*` for the three modules of `components/TotemMark.vue`,
`--topbar-height`, `--sidebar-width`) and redefined under `:root.app-dark`.
`useTheme.ts` toggles `.app-dark` on `<html>` and persists to `localStorage`. Note that
`--app-inset` is global on purpose: a scoped `:global(html.app-dark) .x` does not compile to what
it reads like. `:deep()` is how PrimeVue internals are reached.

## Commit messages

`[TAG] scope: lowercase summary`, with `[INIT]`, `[ADD]`, `[IMP]`, `[REF]`, `[FIX]` and a scope like
`app:`, `auth:` or `repo:`.

The body is the point, and this repo sets a high bar for it: several paragraphs of prose explaining
why the change is shaped this way, which alternative was rejected, and what failure mode it would
have had. Read `git log -1` for the standard before writing one.

## Gotchas

- **Dependencies live in a named Docker volume, not in `app/node_modules` on disk**, and the volume
  is not refreshed when `package.json` changes. After any branch switch: `make install`, then
  `make clean` if that is not enough. `docs/commands.md` calls this the number-one cause of "works
  on my machine".
- `network totem-saas-network … could not be found` → that network belongs to `totem-proxy`: start
  that stack, or `docker network create totem-saas-network`.
- A blank page behind the proxy with 404s on `/assets/…` → the baked-in base path does not match
  what the proxy serves. Check `VITE_BASE_PATH` and rebuild.
- A change to the proxy's `domain` table looks ignored → 30 s Lua cache,
  `curl -X POST http://localhost:9999/_saas/flush-cache`.
- HMR not reacting → only on Docker Desktop or WSL2 with the repo on `/mnt/c`; set
  `VITE_USE_POLLING=1`. It costs real CPU, so leave it off on Linux.
- Behind the proxy the HMR websocket cannot upgrade, so the console shows WebSocket failures. They
  are harmless.

## Known open items

From `README.md`'s "Prochaines étapes", plus the follow-up of the pages/views split:

1. Map 422 responses onto the user form's fields.
2. Replace the hand-written API client with one generated from `/api/v1/openapi.json`.
3. Views in a modal: the first consumers exist -- `BudgetBalanceView` opens
   `BudgetLineListView` and `BudgetPositionFormView` in a `Dialog`, and `BudgetLineListView` opens
   `BudgetLineFormView` in its own, each remounted per open through a `:key` (copy that). Row selection across pages now exists in `ListView`
   (`mode="selection"`), and `RecordBrowser mode="selection"` is the picker around it (filter bar,
   `v-model:selection`, no URL); still open: a many2many field opening it in a Dialog.
