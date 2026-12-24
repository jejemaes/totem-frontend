<script setup lang="ts">
import Card from 'primevue/card'
import ConfirmDialog from 'primevue/confirmdialog'
import { computed, onScopeDispose, ref } from 'vue'

import type { FormData } from '@/components/form/context'
import { activeSwitchField, type FieldSwitchChoice } from '@/components/form/fieldSwitch'
import type {
  HtmlImageBrowse,
  HtmlImageItem,
  HtmlImageUpload,
  HtmlWidgetFetch,
} from '@/components/form/fields/html'
import type { RelationFetch, RelationResolve } from '@/components/form/fields/many2one'
import FieldSwitch from '@/components/form/FieldSwitch.vue'
import Field from '@/components/form/fields/Field.vue'
import Form from '@/components/form/Form.vue'
import { CURRENCY_CODE_CHOICES } from '@/resources/currencies'
import CardViewDemo from '@/views/demo/CardViewDemo.vue'
import ChartViewDemo from '@/views/demo/ChartViewDemo.vue'
import FormViewDemo from '@/views/demo/FormViewDemo.vue'
import ListViewDemo from '@/views/demo/ListViewDemo.vue'

/*
 * Demo page: nothing is sent to the backend. It exists so a form definition can
 * be read side by side with what the components make of it.
 *
 * Two keys are worth attention:
 *  - `note_text` is ABSENT: its <Field> carries a `default`, which therefore
 *    fills the draft and shows up in the payload.
 *  - `colour` is null: that is a real value, so its <Field>'s `default` does
 *    NOT overwrite it.
 */
/**
 * A three-page PDF written by hand, offline: enough to page through and zoom in
 * the `file_viewer` field without a backend. Byte offsets are computed, so the
 * cross-reference table is a valid one -- PDF.js would repair a wrong one
 * silently, and the demo would then not show what a real file does.
 */
function demoPdf(pageCount: number): string {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${pageCount} /Kids [${Array.from(
      { length: pageCount },
      (_, index) => `${4 + index * 2} 0 R`,
    ).join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  for (let index = 0; index < pageCount; index += 1) {
    const stream = `BT /F1 48 Tf 72 700 Td (Page ${index + 1}) Tj ET`
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] ` +
        `/Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + index * 2} 0 R >>`,
      `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    )
  }
  let pdf = '%PDF-1.4\n'
  const offsets = objects.map((body, index) => {
    const offset = pdf.length
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`
    return offset
  })
  const xref = pdf.length
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  pdf += offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return pdf
}

/** A blob: URL stands for the signed media URL a real record carries. */
const DEMO_PDF_URL = URL.createObjectURL(new Blob([demoPdf(3)], { type: 'application/pdf' }))
onScopeDispose(() => URL.revokeObjectURL(DEMO_PDF_URL))

const data = ref<FormData>({
  name: 'Totem',
  // An id from LIBRARY, labelled by `demoCover` above -- the arrangement a real
  // screen has, where the payload nests the record the draft only points at.
  cover: '4',
  description: 'Reception kiosk in the main hall.',
  colour: null,
  quantity: 12,
  rating: 3.14159,
  price: '1234.5',
  price_currency: 'USD',
  due_date: '2024-03-31',
  seen_at: '2024-03-31T14:22:00+02:00',
  swatch: 12,
  // A bare id and NO `record` -- what a many2one filter restored from a URL
  // holds. Only `demoResolve` can label it before the dropdown is opened.
  country: 'BE',
  target_page: 'about-us',
  target_link: null,
  active: true,
  published: null,
  status: 'draft',
  priority: 'normal',
  reference: 'REF-001',
  attachment: DEMO_PDF_URL,
  attachment_mimetype: 'application/pdf',
  secret: null,
  body: '<h2>About us</h2><p>A <strong>reception kiosk</strong> in the main hall.</p>',
  // Deliberately carries a marker AND a <section>, neither of which the editor
  // schema knows without `allowWidget`: this field must therefore open in
  // source mode rather than parsing them away. It is the only place that
  // degradation can be seen without a backend.
  legacy_body:
    '<section><p>Written in the old textarea.</p></section>' +
    '<t-widget name="last-page" attrs=\'{"limit":5}\'></t-widget>',
})

/*
 * A fake media store, so the editor's image picker can be exercised here.
 *
 * In-memory and offline, like everything else on this page: `uploadImage` and
 * `browseImages` are plain functions the caller supplies, so a demo can satisfy
 * their contract with data URIs and never touch /website/medias/. The real ones
 * live in resources/websiteMedias.
 */
const SWATCHES = ['4f46e5', '0891b2', 'ca8a04', 'be123c', '15803d', '7c3aed']

function fakeImage(label: string, colour: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160">
    <rect width="240" height="160" fill="#${colour}"/>
    <text x="120" y="88" font-family="sans-serif" font-size="22" fill="#fff"
          text-anchor="middle">${label}</text>
  </svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

/** Enough rows for the picker's paginator to have something to do. */
const LIBRARY: HtmlImageItem[] = Array.from({ length: 27 }, (_, index) => {
  const kind = index % 3 === 0 ? 'diagram' : index % 3 === 1 ? 'photo' : 'logo'
  const name = `${kind}-${String(index + 1).padStart(2, '0')}.png`
  return {
    id: String(index),
    url: fakeImage(name, SWATCHES[index % SWATCHES.length]),
    name,
    mimetype: 'image/png',
  }
})

/**
 * What `options.record` looks like on a real screen: the shape the API NESTS,
 * whose URL key is `content` -- not the `url` the picker emits. Written that way
 * here on purpose, so the demo exercises the tolerant branch of `toImageItem`
 * rather than the easy one.
 */
const demoCover = { id: '4', name: LIBRARY[4]?.name, content: LIBRARY[4]?.url }

/** Paged and searched in memory, the same shape the backend answers. */
const demoBrowse: HtmlImageBrowse = async (query) => {
  const term = query.search?.toLowerCase() ?? ''
  const matches = term ? LIBRARY.filter((item) => item.name.includes(term)) : LIBRARY
  const start = (query.page - 1) * query.pageSize
  return { items: matches.slice(start, start + query.pageSize), total: matches.length }
}

/*
 * A stand-in widget catalogue, so the generated options form is exercisable on
 * a page with no session that reaches no backend.
 *
 * Deliberately richer than the one widget the backend registers today: an enum
 * reached through `$ref`/`$defs`, a boolean, a float, a required string, and
 * one ARRAY property the generated form cannot express -- so the "not a simple
 * value" warning and its raw-JSON box are visible here without inventing a
 * backend widget to trigger them.
 */
const demoWidgets: HtmlWidgetFetch = async () => [
  {
    id: 'last-page',
    title: 'Last Updated Pages',
    // Copied verbatim from LastUpdatePageWidget.Attributes.model_json_schema().
    attribute_schema: {
      additionalProperties: false,
      properties: {
        heading: {
          default: '',
          description: 'Optional heading above the list.',
          maxLength: 256,
          title: 'Heading',
          type: 'string',
        },
        limit: {
          default: 5,
          description: 'How many pages to list, at most.',
          maximum: 10,
          minimum: 1,
          title: 'Limit',
          type: 'integer',
        },
      },
      title: 'Attributes',
      type: 'object',
    },
  },
  {
    id: 'side-menu',
    title: 'Side Menu',
    // Also verbatim: SideMenuWidget.Attributes.model_json_schema(). It brings a
    // REQUIRED string and a `pattern`, which the dialog checks itself -- the
    // backend refuses a bad one too, but as "Invalid widget parameters" on
    // `content`, pointing at the page body rather than at the field.
    attribute_schema: {
      additionalProperties: false,
      properties: {
        menu_id: {
          description: 'Identifier of the root menu item, whose descendants are listed.',
          maxLength: 32,
          title: 'Menu Id',
          type: 'string',
        },
        heading: {
          default: '',
          description: "Optional heading, overriding the root menu item's name.",
          maxLength: 256,
          title: 'Heading',
          type: 'string',
        },
        css_class: {
          default: '',
          description: 'Optional CSS classes added to every item of the list.',
          maxLength: 128,
          pattern: '^[A-Za-z0-9_\\- ]*$',
          title: 'Css Class',
          type: 'string',
        },
      },
      required: ['menu_id'],
      title: 'Attributes',
      type: 'object',
    },
  },
  {
    id: 'demo-gallery',
    title: 'Image Gallery',
    attribute_schema: {
      $defs: { Layout: { enum: ['grid', 'carousel'], title: 'Layout', type: 'string' } },
      properties: {
        album: { description: 'Which album to show.', title: 'Album', type: 'string' },
        layout: { $ref: '#/$defs/Layout', default: 'grid', description: 'How to arrange them.' },
        columns: { default: 3, maximum: 6, minimum: 1, title: 'Columns', type: 'integer' },
        ratio: { default: 1.5, title: 'Aspect ratio', type: 'number' },
        captions: {
          default: true,
          description: 'Show a caption under each image.',
          title: 'Captions',
          type: 'boolean',
        },
        tags: { items: { type: 'string' }, title: 'Tags', type: 'array' },
      },
      required: ['album'],
      title: 'Attributes',
      type: 'object',
    },
  },
]

/** Reads the picked file into a data URI: no request, no endpoint. */
/*
 * `id` as well as `url`, because the two widgets need different halves: the
 * editor writes the URL into a `src`, while MediaImageField STORES the id --
 * an upload answering without one is refused there, on purpose.
 */
let uploaded = 0
const demoUpload: HtmlImageUpload = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () =>
      resolve({ id: `uploaded-${(uploaded += 1)}`, url: String(reader.result), name: file.name })
    reader.onerror = () => reject(new Error('This file could not be read.'))
    reader.readAsDataURL(file)
  })

/*
 * A fake country endpoint, for the many2one: `fetch` searches it, `resolve`
 * labels a value by id, as the backend's `display-name/` route does. The delay
 * is there so the bare id is visible for a moment before the label lands.
 */
const COUNTRIES = [
  { id: 'BE', name: 'Belgium' },
  { id: 'FR', name: 'France' },
  { id: 'LU', name: 'Luxembourg' },
  { id: 'NL', name: 'Netherlands' },
]

const demoCountries: RelationFetch = async (search) => {
  const term = search?.toLowerCase() ?? ''
  return COUNTRIES.filter((country) => country.name.toLowerCase().includes(term))
}

const demoResolve: RelationResolve = (ids) =>
  new Promise((resolve) => {
    setTimeout(() => resolve(COUNTRIES.filter((country) => ids.includes(country.id))), 600)
  })

const saved = ref<FormData | null>(null)
const changed = ref<FormData | null>(null)

/*
 * Two mutually exclusive fields, and the switch that picks between them.
 *
 * `null` means "deduce it": `target_page` is filled above and `target_link` is
 * not, so the form opens on Page without being told to. Note in the live draft
 * below that the hidden field KEEPS its value -- a payload has to null it
 * explicitly, which is what a resource module does.
 */
const TARGET_CHOICES: FieldSwitchChoice[] = [
  { field: 'target_page', label: 'Page' },
  { field: 'target_link', label: 'Link' },
]
const targetChoice = ref<string | null>(null)

/** The same call the switch makes, so the `v-if` below agrees with what it shows. */
const activeTarget = computed(() =>
  activeSwitchField(TARGET_CHOICES, data.value, targetChoice.value),
)

/** <Form> hands over the whole draft and, separately, only the keys that differ
    from `data` -- what an update should actually PATCH. */
function onSave(payload: FormData, edited: FormData): void {
  saved.value = payload
  changed.value = edited
}

/** A copy of the template below, so the page documents itself. */
const DEFINITION = `<Form :data="data" @save="onSave">
  <Field name="name"        widget="string"    label="Name" required />
  <Field name="description" widget="text"      label="Description" :options="{ rows: 3 }" />
  <Field name="note_text"   widget="string"    label="Note" default="Nothing to report" />
  <Field name="colour"      widget="selection" label="Colour" default="blue"
         :options="{ choices: ['blue', 'red', 'green'] }" />
  <Field name="quantity"    widget="integer"   label="Quantity" :options="{ min: 0 }" />
  <Field name="rating"      widget="float"     label="Rating" />
  <Field name="price"       widget="monetary"  label="Price"
         :options="{ currencyField: 'price_currency' }" />
  <Field name="due_date"    widget="date"      label="Due date" />
  <Field name="seen_at"     widget="datetime"  label="Seen at" />
  <Field name="swatch"      widget="color"     label="Swatch" :options="{ max: 15 }" />
  <Field name="country"     widget="many2one"  label="Country"
         :options="{ fetch: demoCountries, resolve: demoResolve }" />
  <Field name="cover"       widget="media_image" label="Cover image"
         :options="{ record: demoCover, browseImages: demoBrowse,
                     uploadImage: demoUpload, maxUploadBytes: 1024 }" />
  <Field name="active"      widget="boolean"   label="Active" required />
  <Field name="published"   widget="boolean"   label="Published" />
  <Field name="is_company"  widget="boolean_toggle" label="Type"
         :options="{ false_label: 'Person', true_label: 'Company' }" />
  <Field name="status"      widget="selection" label="Status"
         :options="{ choices: [
           { value: 'draft', label: 'Draft' },
           { value: 'done',  label: 'Done' },
         ] }" />
  <Field name="priority"    widget="selection_toggle" label="Priority"
         :options="{ choices: [
           { value: 'low',    label: 'Low' },
           { value: 'normal', label: 'Normal' },
           { value: 'high',   label: 'High' },
         ] }" />
  <Field name="reference"   widget="string"    label="Reference" readonly />
  <Field name="attachment"  widget="file_viewer" label="Attachment"
         :options="{ mimetypeField: 'attachment_mimetype' }" />
  <Field name="secret"      widget="password"  label="Secret"
         :options="{ pattern: '^(?!\\\\d+$).{8,}$',
                     patternMessage: 'At least 8 characters, and not only digits.' }" />
  <Field name="body"        widget="html"      label="Body" required
         :options="{ rows: 8, allowWidget: true, allowColumns: true,
                     fetchWidgets: demoWidgets,
                     uploadImage: demoUpload, browseImages: demoBrowse }" />
  <Field name="legacy_body" widget="html"      label="Legacy body" />
  <FieldSwitch v-model="targetChoice" :choices="TARGET_CHOICES" :values="data" label="Target" />
  <Field v-if="activeTarget === 'target_page'" name="target_page" widget="string" label="Page" />
  <Field v-else                                name="target_link" widget="string" label="Link" />
</Form>`
</script>

<template>
  <section class="page">
    <header class="page__header">
      <div>
        <h1>Form demo</h1>
        <p class="page__subtitle">
          The <code>Form</code> and <code>Field</code> components. Nothing is sent to the backend.
        </p>
      </div>
    </header>

    <div class="cards">
      <Card>
        <template #title>Form</template>
        <template #content>
          <Form :data="data" v-slot="{ draft, dirty }" @save="onSave">
            <Field name="name" widget="string" label="Name" required
                   help="Required: clear it and save to see the error." />

            <Field name="description" widget="text" label="Description" :options="{ rows: 3 }" />

            <Field name="note_text" widget="string" label="Note" default="Nothing to report"
                   help="Key absent from `data`: the value comes from `default`." />

            <Field name="colour" widget="selection" label="Colour" default="blue"
                   :options="{ choices: ['blue', 'red', 'green'] }"
                   help="`data` carries null: the `default` does not overwrite it." />

            <Field name="quantity" widget="integer" label="Quantity" :options="{ min: 0 }"
                   help="A decimal separator is refused as you type." />

            <Field name="rating" widget="float" label="Rating"
                   help="Six decimals kept, no rounding to two." />

            <Field name="price_currency" widget="selection" label="Currency"
                   :options="{ choices: CURRENCY_CODE_CHOICES }"
                   help="Read by the price below through `currencyField`." />

            <Field name="price" widget="monetary" label="Price"
                   :options="{ currencyField: 'price_currency' }"
                   help="Two decimals, and the symbol of the currency above: change it." />

            <Field name="due_date" widget="date" label="Due date"
                   help="Carried as an ISO YYYY-MM-DD string, never shifted by a timezone." />

            <Field name="seen_at" widget="datetime" label="Seen at"
                   help="An instant, carried as an ISO 8601 string: this one DOES have a
                         timezone, and is normalised to UTC when written." />

            <Field name="swatch" widget="color" label="Swatch" :options="{ max: 15 }"
                   help="The value is a palette index; click the selected one again to clear it." />

            <Field name="country" widget="many2one" label="Country"
                   :options="{ fetch: demoCountries, resolve: demoResolve }"
                   help="Starts with a bare id and no record, like a filter restored from a
                         URL: the id shows first, then the label `resolve` fetched." />

            <!-- A relation whose value is the media's id, picked from the
                 editor's own modal. `maxUploadBytes` is deliberately tiny here:
                 it makes the size refusal reachable with any file at hand,
                 offline. -->
            <Field
              name="cover"
              widget="media_image"
              label="Cover image"
              :options="{
                record: demoCover,
                browseImages: demoBrowse,
                uploadImage: demoUpload,
                maxUploadBytes: 1024,
              }"
              help="Chosen from the library, or uploaded. The value is the media's id, not
                    its URL -- save and read it in the payload." />

            <Field name="active" widget="boolean" label="Active" required
                   help="Required, hence radio buttons." />

            <Field name="published" widget="boolean" label="Published"
                   help="Optional, hence a Yes / No / Unset dropdown." />

            <Field name="is_company" widget="boolean_toggle" label="Type"
                   :options="{ false_label: 'Person', true_label: 'Company' }"
                   help="A switch: no Unset, and the value is never null." />

            <Field name="status" widget="selection" label="Status"
                   :options="{ choices: [
                     { value: 'draft', label: 'Draft' },
                     { value: 'done', label: 'Done' },
                   ] }" />

            <Field name="priority" widget="selection_toggle" label="Priority"
                   :options="{ choices: [
                     { value: 'low', label: 'Low' },
                     { value: 'normal', label: 'Normal' },
                     { value: 'high', label: 'High' },
                   ] }"
                   help="The same choices as a selection, as buttons: no Unset." />

            <Field name="reference" widget="string" label="Reference" readonly
                   help="Locked, but still present in the payload." />

            <!-- Display only: the value is the file's URL, here a blob: one
                 standing for a signed media URL, and the widget never emits. -->
            <Field name="attachment" widget="file_viewer" label="Attachment"
                   :options="{ mimetypeField: 'attachment_mimetype' }"
                   help="A PDF drawn by PDF.js: page through it, zoom, fit to the width.
                         An image would be drawn as is, anything else as an icon." />

            <Field name="secret" widget="password" label="Secret"
                   :options="{ pattern: '^(?!\\d+$).{8,}$',
                               patternMessage: 'At least 8 characters, and not only digits.' }"
                   help="Masked, with an eye to reveal it. The pattern is checked as you type
                         -- try 12345678 -- but NOT enforced on save: Form knows `required`
                         only." />

            <Field name="body" widget="html" label="Body" required
                   :options="{ rows: 8, allowWidget: true, allowColumns: true,
                               fetchWidgets: demoWidgets,
                               uploadImage: demoUpload, browseImages: demoBrowse }"
                   help="Rich text. Empty out the document and save: the value is null, not
                         '<p></p>', so `required` still catches it. The image button opens a
                         picker over a fake in-memory library, and the widget button a
                         stand-in catalogue. The columns button inserts a two-column block --
                         put an image in one side and text in the other, then check the
                         source view." />

            <!-- The same widget WITHOUT allowWidget, on content carrying a
                 marker and a <section>. It must open in source mode with a
                 notice: the schema would otherwise delete both on the first
                 keystroke. -->
            <Field name="legacy_body" widget="html" label="Legacy body"
                   :options="{ rows: 6 }"
                   help="Content the editor cannot represent: it opens as HTML source instead
                         of silently dropping what it does not know." />

            <!-- Purely visual: its value is in no draft and in no payload. The
                 active field is deduced from which of the two below is filled. -->
            <FieldSwitch v-model="targetChoice" :choices="TARGET_CHOICES" :values="data"
                         label="Target"
                         help="Deduced from the values, until you pick a side." />

            <Field v-if="activeTarget === 'target_page'" name="target_page" widget="string"
                   label="Page"
                   help="Switch to Link: this key stays in the draft below, and a payload
                         has to null it on purpose." />

            <Field v-else name="target_link" widget="string" label="Link"
                   :options="{ placeholder: 'https://example.com' }" />

            <p class="note">The draft, live — edited: {{ dirty ? 'yes' : 'no' }}</p>
            <pre class="preview">{{ JSON.stringify(draft, null, 2) }}</pre>
          </Form>
        </template>
      </Card>

      <Card>
        <template #title>Last "save" event</template>
        <template #content>
          <pre v-if="saved" class="preview">{{ JSON.stringify(saved, null, 2) }}</pre>
          <p v-else class="note">Nothing saved yet.</p>

          <template v-if="changed">
            <h3>Only what changed</h3>
            <p class="note">What an update would PATCH.</p>
            <pre class="preview">{{ JSON.stringify(changed, null, 2) }}</pre>
          </template>

          <h3>The original <code>data</code></h3>
          <p class="note">
            It never moves: the form works on a copy.
          </p>
          <pre class="preview">{{ JSON.stringify(data, null, 2) }}</pre>
        </template>
      </Card>

      <!-- The whole row: the actions column sits beside the form's card. -->
      <Card class="cards__wide">
        <template #title>Form view and record actions</template>
        <template #content>
          <FormViewDemo />
        </template>
      </Card>

      <!-- The whole row: a table is wider than a form. -->
      <Card class="cards__wide">
        <template #title>List view</template>
        <template #content>
          <ListViewDemo />
        </template>
      </Card>

      <Card class="cards__wide">
        <template #title>Card view</template>
        <template #content>
          <CardViewDemo />
        </template>
      </Card>

      <Card class="cards__wide">
        <template #title>Chart view</template>
        <template #content>
          <ChartViewDemo />
        </template>
      </Card>

      <Card>
        <template #title>Definition</template>
        <template #content>
          <pre class="preview"><code>{{ DEFINITION }}</code></pre>
        </template>
      </Card>
    </div>

    <!-- The confirmations of the record actions. AdminLayout mounts the app's
         one; this page lives in BlankLayout, which has none. -->
    <ConfirmDialog />
  </section>
</template>

<style scoped>
.cards__wide {
  grid-column: 1 / -1;
  min-width: 0;
}

.preview {
  margin: 0;
  padding: 0.75rem;
  overflow-x: auto;
  border: 1px solid var(--app-border);
  border-radius: 6px;
  background: var(--app-bg);
  font-size: 0.8rem;
  line-height: 1.5;
}

h3 {
  margin: 1.5rem 0 0.25rem;
  font-size: 1rem;
}
</style>
