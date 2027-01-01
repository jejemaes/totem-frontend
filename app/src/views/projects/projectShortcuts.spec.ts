import { describe, expect, it } from 'vitest'

import { projectShortcuts, type ProjectGenerated } from './projectShortcuts'

const EVERYTHING: ProjectGenerated = {
  account: { id: 'a1', code: 'WEB', name: 'Website' },
  budget: { id: 'b1', name: 'Website' },
  document_folder: { id: 'f1', name: 'Website' },
}
const NOTHING: ProjectGenerated = { account: null, budget: null, document_folder: null }

const ALL_SCOPES = (): boolean => true
const NO_SCOPE = (): boolean => false
const only =
  (...scopes: string[]) =>
  (scope: string): boolean =>
    scopes.includes(scope)

describe('projectShortcuts', () => {
  it('offers every button on a project that generated everything, to a user holding every scope', () => {
    expect(projectShortcuts(EVERYTHING, ALL_SCOPES)).toEqual({
      edit: true,
      uploadInvoice: true,
      expenses: true,
      uploadDocument: true,
      movements: true,
      budget: true,
      documents: true,
    })
  })

  it('offers only the edit on a project that generated nothing', () => {
    expect(projectShortcuts(NOTHING, ALL_SCOPES)).toEqual({
      edit: true,
      uploadInvoice: false,
      expenses: false,
      uploadDocument: false,
      movements: false,
      budget: false,
      documents: false,
    })
  })

  it('offers nothing without a scope', () => {
    expect(Object.values(projectShortcuts(EVERYTHING, NO_SCOPE)).some(Boolean)).toBe(false)
  })

  it('asks for EVERY scope of a route, not one of them', () => {
    // Reading the project is not enough to open its form: the route wants the update.
    expect(projectShortcuts(EVERYTHING, only('totem.project.read')).edit).toBe(false)
    // The movements route reads the account too.
    expect(projectShortcuts(EVERYTHING, only('totem.accountmovement.read')).movements).toBe(false)
    expect(
      projectShortcuts(EVERYTHING, only('totem.account.read', 'totem.accountmovement.read'))
        .movements,
    ).toBe(true)
    expect(projectShortcuts(EVERYTHING, only('totem.budget.read')).budget).toBe(false)
  })

  it('splits the upload from the list it counts: creating is not reading', () => {
    expect(projectShortcuts(EVERYTHING, only('totem.expense.create'))).toMatchObject({
      uploadInvoice: true,
      expenses: false,
    })
    expect(projectShortcuts(EVERYTHING, only('totem.expense.read'))).toMatchObject({
      uploadInvoice: false,
      expenses: true,
    })
  })

  it('ties each upload to what it files into', () => {
    const accountOnly: ProjectGenerated = { ...NOTHING, account: EVERYTHING.account }
    const folderOnly: ProjectGenerated = { ...NOTHING, document_folder: EVERYTHING.document_folder }
    expect(projectShortcuts(accountOnly, ALL_SCOPES)).toMatchObject({
      uploadInvoice: true,
      expenses: true,
      uploadDocument: false,
    })
    expect(projectShortcuts(folderOnly, ALL_SCOPES)).toMatchObject({
      uploadInvoice: false,
      uploadDocument: true,
    })
  })
})
