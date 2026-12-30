import { describe, expect, it } from 'vitest'

import type { ListQuery, Page } from '@/api/list'
import type { RecordAction } from '@/components/actions/actions'

import { defineRecordSource, resolveSource } from './recordSource'

type Doc = { id: string; name: string }
type DocFilters = { search: string | null }

async function fetchDocs(_query: ListQuery<DocFilters>): Promise<Page<Doc>> {
  return { count: 0, next: null, previous: null, results: [] }
}

const open: RecordAction<Doc> = { key: 'open', label: 'Open', run: () => undefined }
const archive: RecordAction<Doc> = { key: 'archive', label: 'Archive', run: () => undefined }

const SOURCE = defineRecordSource<Doc, DocFilters>({
  fetchPage: fetchDocs,
  filterFields: {},
  sortField: 'create_date',
  sortOrder: -1,
  sortable: ['create_date', 'name'],
  extraFields: ['file'],
  recordActions: [open],
})

describe('resolveSource', () => {
  it('runs on the source when the view says nothing', () => {
    expect(resolveSource(SOURCE, {})).toEqual({
      fetchPage: fetchDocs,
      sortField: 'create_date',
      sortOrder: -1,
      sortable: ['create_date', 'name'],
      extraFields: ['file'],
      recordActions: [open],
      selectionActions: [],
    })
  })

  it('lets a prop win over the source', () => {
    const settings = resolveSource(SOURCE, {
      sortField: 'name',
      sortOrder: 1,
      recordActions: [archive],
    })
    expect(settings.sortField).toBe('name')
    expect(settings.sortOrder).toBe(1)
    expect(settings.recordActions).toEqual([archive])
  })

  it('reads a null prop as unsaid', () => {
    expect(resolveSource(SOURCE, { sortField: null }).sortField).toBe('create_date')
  })

  it('merges the extra fields, the source first and without a duplicate', () => {
    expect(resolveSource(SOURCE, { extraFields: ['name', 'file'] }).extraFields).toEqual([
      'file',
      'name',
    ])
  })

  it('falls back to the defaults without a source', () => {
    expect(resolveSource<Doc, DocFilters>(undefined, { fetchPage: fetchDocs })).toEqual({
      fetchPage: fetchDocs,
      sortField: null,
      sortOrder: 1,
      sortable: undefined,
      extraFields: [],
      recordActions: [],
      selectionActions: [],
    })
  })

  it('refuses a view with nothing to fetch', () => {
    expect(() => resolveSource<Doc, DocFilters>(undefined, {})).toThrow(/fetch-page/)
  })
})
