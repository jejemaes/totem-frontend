import { describe, expect, it } from 'vitest'

import type { DocumentFolderTreeNode } from '@/resources/documentFolders'

import {
  ALL_DOCUMENTS_KEY,
  documentDragData,
  expandedFolderKeys,
  folderCrumbs,
  folderEditLabel,
  folderFiltersFor,
  folderPath,
  folderSteps,
  folderTreeNodes,
  moveTargetFor,
  NO_FOLDER_KEY,
  readDocumentDragData,
  rootedFolderFilters,
  selectedFolderKey,
  uploadFolderFor,
} from './documentFolderTree'

const FOREST: DocumentFolderTreeNode[] = [
  {
    id: 'suppliers',
    name: 'Suppliers',
    children: [
      { id: 'invoices', name: 'Invoices', children: [{ id: 'q1', name: 'Q1', children: [] }] },
    ],
  },
  { id: 'hr', name: 'HR', children: [] },
]

describe('folderTreeNodes', () => {
  it('puts All documents and No folder first, then the folders', () => {
    const nodes = folderTreeNodes(FOREST, null)
    expect(nodes.map((node) => node.key)).toEqual([
      ALL_DOCUMENTS_KEY,
      NO_FOLDER_KEY,
      'suppliers',
      'hr',
    ])
    expect(nodes[2]?.children?.[0]?.children?.[0]?.key).toBe('q1')
  })

  it('offers no No folder when rooted, and marks the root', () => {
    const nodes = folderTreeNodes([FOREST[0]!], 'suppliers')
    expect(nodes.map((node) => node.key)).toEqual([ALL_DOCUMENTS_KEY, 'suppliers'])
    expect(nodes[1]?.data.isRoot).toBe(true)
    expect(nodes[1]?.children?.[0]?.data.isRoot).toBe(false)
  })
})

describe('folder projects', () => {
  const PROJECT = { id: 'p1', code: 'WEB', name: 'Website' }

  it('carries the project of a folder onto its node, null for the others', () => {
    const forest: DocumentFolderTreeNode[] = [
      { id: 'web', name: 'Website', project: PROJECT, children: [] },
      ...FOREST,
    ]
    const nodes = folderTreeNodes(forest, null)
    expect(nodes[2]?.data.project).toEqual({ code: 'WEB', name: 'Website' })
    expect(nodes[3]?.data.project).toBeNull()
    expect(nodes[0]?.data.project).toBeNull()
  })

  it('offers no rename on a project folder, and nothing at all on a project root', () => {
    const project = { code: 'WEB', name: 'Website' }
    expect(folderEditLabel({ folderId: 'a', isRoot: false, project: null })).toBe('Rename or move')
    expect(folderEditLabel({ folderId: 'a', isRoot: true, project: null })).toBe('Rename')
    expect(folderEditLabel({ folderId: 'a', isRoot: false, project })).toBe('Move')
    expect(folderEditLabel({ folderId: 'a', isRoot: true, project })).toBeNull()
  })
})

describe('selectedFolderKey', () => {
  it('is All documents when nothing is filtered, unrooted', () => {
    expect(selectedFolderKey({ folder: null, folder_tree: null }, null)).toBe(ALL_DOCUMENTS_KEY)
  })

  it('reads a folder, typed or as a raw URL string', () => {
    expect(selectedFolderKey({ folder: ['q1'] }, null)).toBe('q1')
    expect(selectedFolderKey({ folder: 'q1' }, null)).toBe('q1')
  })

  it('reads the null token as No folder, unrooted only', () => {
    expect(selectedFolderKey({ folder: 'null' }, null)).toBe(NO_FOLDER_KEY)
    expect(selectedFolderKey({ folder: 'null' }, 'suppliers')).toBeNull()
  })

  it('reads folder_tree on the root as All documents of a rooted manager', () => {
    expect(selectedFolderKey({ folder_tree: 'suppliers' }, 'suppliers')).toBe(ALL_DOCUMENTS_KEY)
  })

  it('highlights nothing for what no node describes', () => {
    expect(selectedFolderKey({ folder: 'a,b' }, null)).toBeNull()
    expect(selectedFolderKey({ folder_tree: 'invoices' }, null)).toBeNull()
    expect(selectedFolderKey({ folder: null, folder_tree: null }, 'suppliers')).toBeNull()
  })

  it('round-trips with folderFiltersFor', () => {
    for (const [key, root] of [
      [ALL_DOCUMENTS_KEY, null],
      [NO_FOLDER_KEY, null],
      ['q1', null],
      [ALL_DOCUMENTS_KEY, 'suppliers'],
      ['q1', 'suppliers'],
    ] as const) {
      expect(selectedFolderKey(folderFiltersFor(key, root), root)).toBe(key)
    }
  })
})

describe('folderFiltersFor', () => {
  it('filters a folder on its DIRECT documents, and clears the other key', () => {
    expect(folderFiltersFor('q1', null)).toEqual({ folder: ['q1'], folder_tree: null })
  })

  it('confines All documents to the root when rooted', () => {
    expect(folderFiltersFor(ALL_DOCUMENTS_KEY, 'suppliers')).toEqual({
      folder: null,
      folder_tree: 'suppliers',
    })
    expect(folderFiltersFor(ALL_DOCUMENTS_KEY, null)).toEqual({ folder: null, folder_tree: null })
  })
})

describe('rootedFolderFilters', () => {
  it('confines a rooted manager whose folder filters are blank', () => {
    expect(rootedFolderFilters({ folder: null, folder_tree: '' }, 'r')).toEqual({
      folder: null,
      folder_tree: 'r',
    })
  })

  it('leaves alone an unrooted manager, or one already filtered', () => {
    expect(rootedFolderFilters({}, null)).toBeNull()
    expect(rootedFolderFilters({ folder: 'q1' }, 'r')).toBeNull()
  })
})

describe('uploadFolderFor', () => {
  it('files in the selected folder', () => {
    expect(uploadFolderFor('q1', null)).toBe('q1')
  })

  it('files in none on All documents or No folder, unrooted', () => {
    expect(uploadFolderFor(ALL_DOCUMENTS_KEY, null)).toBeNull()
    expect(uploadFolderFor(NO_FOLDER_KEY, null)).toBeNull()
  })

  it('files in the root on All documents, rooted', () => {
    expect(uploadFolderFor(ALL_DOCUMENTS_KEY, 'r')).toBe('r')
    expect(uploadFolderFor(null, 'r')).toBe('r')
  })
})

describe('moveTargetFor', () => {
  it('moves into a folder, or out of every folder on No folder', () => {
    expect(moveTargetFor('q1')).toEqual({ folder: 'q1' })
    expect(moveTargetFor(NO_FOLDER_KEY)).toEqual({ folder: null })
  })

  it('refuses All documents, which is not a place', () => {
    expect(moveTargetFor(ALL_DOCUMENTS_KEY)).toBeUndefined()
  })
})

describe('folderPath and expandedFolderKeys', () => {
  it('walks from the top down to the folder', () => {
    expect(folderPath(FOREST, 'q1')?.map((folder) => folder.id)).toEqual([
      'suppliers',
      'invoices',
      'q1',
    ])
    expect(folderPath(FOREST, 'nope')).toBeNull()
  })

  it('opens the ancestors of the selection, and the root', () => {
    expect(expandedFolderKeys(FOREST, 'q1', null)).toEqual({ suppliers: true, invoices: true })
    expect(expandedFolderKeys(FOREST, null, 'suppliers')).toEqual({ suppliers: true })
  })
})

describe('document drag data', () => {
  it('round-trips the ids', () => {
    expect(readDocumentDragData(documentDragData(['a', 'b']))).toEqual(['a', 'b'])
  })

  it('reads anything else as nothing', () => {
    expect(readDocumentDragData('not json')).toEqual([])
    expect(readDocumentDragData('{"id": "a"}')).toEqual([])
    expect(readDocumentDragData('[1, 2]')).toEqual([])
  })
})

describe('folderSteps', () => {
  it('walks down to the selected folder, each step with the query selecting it', () => {
    expect(folderSteps(FOREST, 'q1', null)).toEqual([
      { label: 'Suppliers', query: { folder: 'suppliers' } },
      { label: 'Invoices', query: { folder: 'invoices' } },
      { label: 'Q1', query: { folder: 'q1' } },
    ])
  })

  it('names "No folder" alone, by its null token', () => {
    expect(folderSteps(FOREST, NO_FOLDER_KEY, null)).toEqual([
      { label: 'No folder', query: { folder: 'null' } },
    ])
  })

  it('has nothing to name for every document, several folders or an unknown one', () => {
    expect(folderSteps(FOREST, ALL_DOCUMENTS_KEY, null)).toEqual([])
    expect(folderSteps(FOREST, null, null)).toEqual([])
    expect(folderSteps(FOREST, 'gone', null)).toEqual([])
  })
})

describe('folderCrumbs', () => {
  const href = (query: Record<string, string>): string =>
    '/docs?' + new URLSearchParams({ view_type: 'list', ...query }).toString()

  it('leads each folder back to its content, and the last one to where the user was', () => {
    const steps = folderSteps(FOREST, 'q1', null)
    const current = '/docs?view_type=list&folder=q1&page=3'
    expect(folderCrumbs('Documents', steps, href, current)).toEqual([
      { label: 'Documents', to: '/docs?view_type=list' },
      { label: 'Suppliers', to: '/docs?view_type=list&folder=suppliers' },
      { label: 'Invoices', to: '/docs?view_type=list&folder=invoices' },
      { label: 'Q1', to: '/docs?view_type=list&folder=q1&page=3' },
    ])
  })

  it('is the list alone, where the user was, with no folder to name', () => {
    expect(folderCrumbs('Documents', [], href, '/docs?search=rent')).toEqual([
      { label: 'Documents', to: '/docs?search=rent' },
    ])
  })
})
