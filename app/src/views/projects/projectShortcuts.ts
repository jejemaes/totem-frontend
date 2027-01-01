/*
 * Which buttons a project's dashboard card offers -- with no dependency on Vue.
 *
 * Each needs TWO things: the scopes its request or its route requires, and
 * what the project generated (its options). A button failing either would
 * answer 403, or lead nowhere: "View Budget" on a project without a budget has
 * no budget to open. Kept apart, with a spec, because both mistakes stay
 * invisible until a user with fewer scopes -- or an older project -- hits them.
 *
 * The scopes of a ROUTE are its `meta.permissions`, ALL of them: the guard
 * sends a user holding only some to /403. They are copied here, not read from
 * the router, which a view-side module must not import.
 */

import type { ProjectRow } from '@/resources/projects'

export interface ProjectShortcuts {
  /** The project's form: `project-edit`. */
  edit: boolean
  /** `POST /accounting/expenses/upload/`, booked on the project's account. */
  uploadInvoice: boolean
  /** The expenses list, filtered on the project's account: the count beside the upload. */
  expenses: boolean
  /** `POST /document/documents/upload/`, filed in the project's folder. */
  uploadDocument: boolean
  /** The movements of the project's account: what "Actual" leads to. */
  movements: boolean
  /** The project's budget form: what "Planned" leads to. */
  budget: boolean
  /** The documents of the project's folder. */
  documents: boolean
}

/** What the buttons read of a project: what it generated. */
export type ProjectGenerated = Pick<ProjectRow, 'account' | 'budget' | 'document_folder'>

export function projectShortcuts(
  project: ProjectGenerated,
  can: (scope: string) => boolean,
): ProjectShortcuts {
  const all = (scopes: readonly string[]): boolean => scopes.every(can)
  const hasAccount = project.account != null
  const hasBudget = project.budget != null
  const hasFolder = project.document_folder != null
  return {
    edit: all(['totem.project.read', 'totem.project.update']),
    uploadInvoice: hasAccount && all(['totem.expense.create']),
    expenses: hasAccount && all(['totem.expense.read']),
    uploadDocument: hasFolder && all(['totem.document.create']),
    movements: hasAccount && all(['totem.account.read', 'totem.accountmovement.read']),
    budget: hasBudget && all(['totem.budget.read', 'totem.budget.update']),
    documents: hasFolder && all(['totem.document.read']),
  }
}
