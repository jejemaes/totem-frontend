/*
 * The record actions a document offers wherever it is drawn: a card's "⋮"
 * and a table row's buttons. Declared once, so the two cannot disagree on
 * when a document has something to download -- the table used to carry its
 * own `<a download>` button, which did.
 */
import type { RecordAction } from '@/components/actions/actions'
import type { DocumentRow } from '@/resources/documents'

/**
 * A click on a throwaway `<a download>`: the URL is signed and same-origin, so
 * the browser saves the file under its name rather than opening it.
 * `window.open` would display a PDF or an image instead, and be blocked as a
 * popup once a menu's click is no longer the current gesture.
 */
function download(document: DocumentRow): void {
  if (!document.file) return
  const link = window.document.createElement('a')
  link.href = document.file
  link.download = document.name
  link.click()
}

/** On a file only -- a text has none. Reads `file`: a view declaring no
    <Field> for it must ask for it in `extra-fields`. */
export const DOWNLOAD_DOCUMENT: RecordAction<DocumentRow> = {
  key: 'download',
  label: 'Download',
  icon: 'pi pi-download',
  condition: (document) => typeof document.file === 'string' && document.file !== '',
  run: ([document]) => download(document),
}
