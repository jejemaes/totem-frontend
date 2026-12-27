/*
 * Contracts shared by every field component.
 *
 * Types only: this module is imported by every component in this folder and by
 * ../context.ts, so it must never pull in a runtime dependency. The imports
 * below are `import type`, so they are erased at compile time -- many2one.ts
 * and html.ts import FieldValue back from here, and only a runtime cycle
 * would be a problem.
 */

import type {
  HtmlImageBrowse,
  HtmlImageUpload,
  HtmlToolbarGroup,
  HtmlWidgetFetch,
} from './html'
import type {
  RelationDisplay,
  RelationFetch,
  RelationRecord,
  RelationResolve,
} from './many2one'

/** The widget names accepted by `<Field widget="...">`. */
export type Widget =
  | 'string'
  | 'boolean'
  | 'boolean_toggle'
  | 'text'
  | 'integer'
  | 'float'
  | 'monetary'
  | 'selection'
  | 'selection_toggle'
  | 'date'
  | 'datetime'
  | 'color'
  | 'many2one'
  | 'many2many_tags'
  | 'media_image'
  | 'html'
  | 'password'
  | 'file_viewer'

/**
 * What a field can hold -- deliberately narrow: exactly what the widgets in
 * this folder can produce. A date is an ISO `YYYY-MM-DD` string, an instant is an ISO 8601
 * one, a colour is a palette index and a many-to-one is the id of the related
 * record, so none of those widened this. A many-to-many did: its value is the
 * list of ids of the related records, and there is no primitive that carries a
 * list.
 *
 * INVARIANT held by every scalar widget: an empty field is `null`. Never '',
 * never NaN, never undefined -- and, for HtmlField, never the `"<p></p>"`
 * ProseMirror serialises an untouched document as (see isEmptyHtml). A list-valued widget holds the same line by
 * being empty as `[]`, never as `null` -- see isEmpty, which reads both as
 * empty so `required` cannot be fooled.
 *
 * INVARIANT held by every list-valued widget, and load-bearing: it NEVER
 * mutates its value in place, it always emits a NEW array. <Form> keeps its
 * baseline as a shallow copy, so an in-place push would edit the baseline too
 * and the field would read as permanently untouched.
 */
export type FieldValue = string | number | boolean | null | (string | number)[]

/** One entry of a dropdown. */
export interface SelectionChoice {
  value: string | number
  label: string
}

/** A bare string or number is shorthand for `{ value: x, label: String(x) }`. */
export type ChoiceInput = string | number | SelectionChoice

/**
 * A PrimeVue `Tag` severity: the colour of a badge. A severity rather than a
 * palette index (`FIELD_COLORS`): a status MEANS something -- green is done,
 * red is cancelled -- and the severities already follow the light/dark theme.
 */
export type BadgeSeverity = 'secondary' | 'info' | 'success' | 'warn' | 'danger' | 'contrast'

/**
 * How a list cell sets its text: `code` for an identifier read character by
 * character (a code, a number, an IBAN, a URL), `sentinel` for a word standing
 * in for a value (muted italic). `normal` is the default.
 */
export type CellStyling = 'normal' | 'code' | 'sentinel'

/**
 * Free-form configuration, interpreted by each widget. The keys below are the
 * ones the widgets read; anything else is carried and ignored -- which is
 * what makes this an extension point rather than a fixed schema.
 */
export interface FieldOptions {
  /** SelectionField: the choice list. Required for that widget. */
  choices?: ChoiceInput[]
  /**
   * The list's `selection_badge` cell: the badge colour of each value, keyed by
   * the value. A value missing from it -- or one the backend grew since -- is
   * drawn `secondary`, the neutral one. The label still comes from `choices`.
   */
  badges?: Readonly<Record<string, BadgeSeverity>>
  /**
   * The input's hint on a form. On a list column, what an EMPTY cell says in
   * place of the dash, drawn as a `sentinel` -- `General` for a category with
   * no account, where a dash would read as a missing value.
   */
  placeholder?: string
  /** Any list column, its own slot included: see CellStyling. `normal` when absent. */
  styling?: CellStyling
  /** TextField: textarea height. */
  rows?: number
  /** CharField */
  maxLength?: number
  /**
   * PasswordField: a regular expression the value is expected to match, as a
   * source string. OFF when absent. Shown under the field as you type, NOT
   * enforced by <Form> -- a caller that must refuse a mismatch runs
   * `patternError` (password.ts) before sending. The backend stays the
   * authority.
   */
  pattern?: string
  /** PasswordField: the message for a value that does not match `pattern`. */
  patternMessage?: string
  /** PasswordField: the input's `autocomplete` -- `current-password` or
      `new-password`, so a password manager knows which one to fill or save.
      Defaults to `off`. */
  autocomplete?: string
  /** IntegerField / FloatField */
  min?: number
  /** IntegerField / FloatField; ColorIntegerField: the highest palette index. */
  max?: number
  /** DateField: the selectable range, as ISO `YYYY-MM-DD` strings.
      DateTimeField: the same keys, read as ISO 8601 instants. */
  minDate?: string
  maxDate?: string
  /** FloatField: how many decimals are kept. */
  maxFractionDigits?: number
  /**
   * MonetaryField, and the list's `monetary` cell: the key holding the ISO
   * code of the amount's currency (`'currency_code'`) -- a sibling field of the
   * form, read through `values`, or a key of the row. Its symbol is drawn on
   * the currency's side. Absent, the deployment's `default_currency` (GET
   * /system/) is used; naming an empty key or an unknown code, the amount is a
   * bare 2-decimal number. A KEY rather than a code: on a list every row may be
   * in another currency, and on a form the currency is edited beside it.
   */
  currencyField?: string
  /**
   * The list's `monetary` cell: a negative amount drawn red, a positive one in
   * the primary colour -- a debit and a credit, the accounting convention. OFF
   * by default: a total or a planned amount has no side.
   */
  colorSign?: boolean
  /**
   * FileViewerField: the key holding the file's mimetype (`'file_mimetype'`),
   * a sibling field read through `values`, as `currencyField` is. It decides
   * whether the URL is drawn as an image, a PDF or an icon. Absent, the type is
   * guessed from the URL's extension -- unreliable on a signed private URL.
   */
  mimetypeField?: string
  /**
   * FileViewerField: no "Open in a new tab" / "Download" under a drawn image,
   * for a form that already offers its own (DocumentFormView). OFF by default:
   * an image that fails to load, and a file drawn as an icon, keep them --
   * they are then the only way to the file.
   */
  hideLinks?: boolean
  /** BooleanField: force the control shape instead of deriving it from `required`. */
  display?: 'radio' | 'select'
  /**
   * BooleanToggleField: the text beside each side of the switch -- `true_label`
   * on the right, `false_label` on the left. Default to Yes / No. Snake_case,
   * unlike the keys around them: they name what the backend would call them.
   */
  true_label?: string
  false_label?: string
  /**
   * ManyToOneField / ManyToManyTagsField: loads the candidates. REQUIRED for
   * both -- it is what carries the endpoint, its `?fields=` list and the name
   * of its search parameter, all of which belong to a resource module.
   */
  fetch?: RelationFetch
  /**
   * ManyToOneField: labels a value that came with no `record` -- one request,
   * fired on mount and on each new value, ONLY when nothing else labels it.
   * ManyToManyTagsField: the same, for the ids no `records` entry nor fetch
   * names, in one request.
   *
   * Absent, the field shows the bare id until its dropdown is first opened.
   * That is fine on a form, which passes `record`, and wrong on a filter, which
   * cannot: all a filter restored from a URL holds is the id. A many2one filter
   * should therefore always pass the resource's `xxxDisplayNames`.
   */
  resolve?: RelationResolve
  /**
   * ManyToOneField / MediaImageField: the related record as the resource
   * returned it, nested. It is what read-only displays -- with it, that mode
   * needs no request at all -- and what keeps the selected entry labelled while
   * a search excludes it.
   *
   * On MediaImageField it is also what carries the thumbnail, and its URL may
   * arrive under `content` (how the API names a media's file) or under `url`
   * (how the picker names it) -- see mediaImage.ts, which reads both.
   */
  record?: RelationRecord | null
  /**
   * ManyToManyTagsField: the related records as the resource returned them,
   * nested. The plural of `record`, and it carries more weight here: nothing is
   * fetched until the dropdown is opened, so until then this is the ONLY thing
   * that can label the chips. Omitting it shows bare ids.
   */
  records?: RelationRecord[] | null
  /** ManyToOneField / ManyToManyTagsField: builds the label of a record.
      Defaults to displayRelation. */
  relationDisplay?: RelationDisplay
  /** ManyToOneField / ManyToManyTagsField: permission required to read the
      related endpoint. Without it the field degrades to its read-only display
      instead of a 403. */
  permission?: string
  /** ManyToOneField / ManyToManyTagsField: the filter box of the dropdown.
      On by default. */
  filter?: boolean
  /** ManyToOneField / ManyToManyTagsField: how long to wait after a keystroke
      before searching, in ms. */
  filterDelay?: number
  filterPlaceholder?: string
  /**
   * HtmlField / MediaImageField: uploads an image and answers where it now
   * lives. REQUIRED for the image button, which is simply not rendered without
   * it -- the same refusal to guess an endpoint as `fetch` for the relation
   * fields. It is what carries POST /website/medias/ and its multipart field
   * name, both of which belong to a resource module.
   *
   * MediaImageField additionally needs the `id` of the stored row in the
   * result: its value IS that id. An uploader that answers without one gets a
   * message saying so rather than a URL written into a relation.
   */
  uploadImage?: HtmlImageUpload
  /**
   * HtmlField / MediaImageField: loads one page of the media library, for the
   * image picker's grid of existing files. Optional -- without it the picker
   * offers the upload alone. Same refusal to guess an endpoint as `uploadImage`
   * above: it is what carries GET /website/medias/ and the name of its search
   * parameter.
   */
  browseImages?: HtmlImageBrowse
  /** HtmlField / MediaImageField: permission required to browse the library.
      Without the scope the picker drops its grid and keeps its upload -- the two
      are separate routes behind separate scopes, so one being refused says
      nothing about the other. */
  browsePermission?: string
  /** HtmlField / MediaImageField: permission required to upload. Without the
      scope the image button is hidden and the rest of the toolbar is untouched
      -- one button rather than a whole field, unlike `permission` above. Kept
      separate from it on purpose: that key means "may read the related
      endpoint", and one option answering two questions is how a widget ends up
      unable to express "may edit, may not upload". */
  uploadPermission?: string
  /** HtmlField / MediaImageField: largest image accepted, in bytes. Refused in
      the browser, because nothing in the stack answers an oversized upload with
      a JSON 413 the user could read. */
  maxUploadBytes?: number
  /** HtmlField: hides the source/WYSIWYG toggle, for a form where raw HTML has
      no business being reachable. On by default. */
  source?: boolean
  /**
   * HtmlField: keep the backend's `<t-widget>` markers editable. OFF by
   * default, mirroring HtmlFieldMixin's own `allow_widget=False`: a column that
   * holds plain prose rejects the marker server-side, so a field over it has no
   * business carrying the concept. Only `Page.content` sets it today.
   *
   * Read once, at construction: it selects the extension list, and flipping it
   * afterwards would mean rebuilding the editor.
   *
   * Leaving it off is SAFE, not lossy -- content that does carry a marker opens
   * in source mode with a notice rather than having it silently parsed away.
   */
  allowWidget?: boolean
  /**
   * HtmlField: loads the widget catalogue for the toolbar's widget button.
   *
   * Needed on TOP of `allowWidget`, not instead of it: that flag is what lets
   * the field carry markers at all, and it keeps preserving and displaying the
   * ones already in the content even with no loader here. This only adds the
   * ability to insert one.
   */
  fetchWidgets?: HtmlWidgetFetch
  /** HtmlField: permission required to list the widget types. Without the scope
      the widget button is hidden, exactly as `uploadPermission` hides the image
      upload -- and the markers already in the content are still shown. */
  widgetPermission?: string
  /**
   * HtmlField: offer the two-column block -- two side-by-side columns, each
   * holding ordinary rich text. OFF by default, like `allowWidget`.
   *
   * Unlike `allowWidget` it mirrors NO backend flag, and that is the one thing
   * worth knowing about it: a `<div class="t-row">` is plain HTML that every
   * HtmlField accepts, so nothing server-side would refuse one in a footer. The
   * gate is editorial -- a footer and a sidebar are not places for a
   * two-column layout -- not a server contract.
   *
   * Read once, at construction, for the same reason as `allowWidget`: it selects
   * members of the extension list.
   *
   * Leaving it off is SAFE, not lossy -- content that does carry a block opens in
   * source mode with a notice rather than having it silently unwrapped.
   */
  allowColumns?: boolean
  /** HtmlField: which groups of buttons to show, in this order. Defaults to all
      of them. */
  toolbar?: HtmlToolbarGroup[]
  /** Card `text` field: the most characters shown, cut at a word and ended
      with an ellipsis. Absent: the whole text. Display only -- a form never
      reads it. */
  truncate?: number
  [key: string]: unknown
}

/** The props every field component shares. */
export interface FieldProps {
  label?: string
  /** Explanatory line shown under the control. */
  help?: string
  widget?: Widget
  options?: FieldOptions
  required?: boolean
  readonly?: boolean
  /** Applied when the form's `data` does not carry the key. `null` when not given. */
  default?: FieldValue
}

/**
 * What a concrete widget takes: the shared props plus the v-model.
 *
 * A widget is an ordinary `v-model` component -- it injects nothing, which
 * keeps it usable alone, outside a <Form>. Field.vue is what bridges it to the
 * form context.
 */
export interface WidgetProps extends FieldProps {
  modelValue: FieldValue
  /** `true` when the field is in error: PrimeVue's red ring. */
  invalid?: boolean
  /** Error message to show under the control. */
  error?: string
  /**
   * Every value in the form, read-only. Supplied by <Field> so a widget can
   * depend on a sibling (conditional choices, and so on).
   */
  values?: Readonly<Record<string, FieldValue>>
}
