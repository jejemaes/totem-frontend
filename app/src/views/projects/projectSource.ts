/*
 * What the project views share -- the cards and the table: how projects are
 * fetched, filtered and sorted, and what can be done to one: Archive and
 * Restore (see records/recordSource.ts). No Delete: a project is never
 * deleted, and the backend has no route for it.
 *
 * Archive and Restore go through `toggle-archive/`, which takes a FILTER, not
 * a record: each action sends the ids it acts on. It is declared ONCE as a
 * selection action, then adapted -- to the records a card or a row holds
 * (`reload`, the route answers 204), and to the form's one record by
 * `forRecord`, which reads the project again for the form to re-seed from.
 * The condition is the stored `active`: Archive on an active project, Restore
 * on an archived one, never both.
 *
 * Start, Close and Reset move the status, one step each: created -> running,
 * running -> finished, finished -> created. A PATCH of `status` on ONE
 * project -- there is no bulk route, hence no `multi` -- whose answer is the
 * stored project after it: the form re-seeds from it (the backend stamped the
 * dates), a card grid or a list reloads its page. They are the ONLY way the
 * status moves here: the form shows it read-only. The backend also allows
 * created -> finished directly; no action offers it.
 */

import {
  forRecord,
  type RecordAction,
  type SelectionAction,
} from '@/components/actions/actions'
import type { FilterFields } from '@/components/filters/filters'
import { defineRecordSource } from '@/components/records/recordSource'
import {
  fetchProject,
  listProjects,
  PROJECT_SORTABLE,
  PROJECT_STATUS_CHOICES,
  toggleProjectsArchive,
  updateProject,
  type ProjectDetail,
  type ProjectFilters,
  type ProjectRow,
  type ProjectStatus,
} from '@/resources/projects'
import { contactDisplayNames, displayContact, searchContacts } from '@/resources/contacts'
import { displayUser, searchUsers, userDisplayNames } from '@/resources/users'

/**
 * Keyed by the query parameter the API takes and the one that ends up in the
 * URL. `active` is ON when the screen is opened from the menu -- whose link
 * carries `?active=true` -- not forced here: a default hidden in the
 * declaration could not be cleared from the bar, and a link or Back restoring
 * "every project" would be overridden.
 */
const FILTER_FIELDS: FilterFields = {
  search: {
    type: 'string',
    label: 'Search',
    help_text: 'Matches the code or the name.',
  },
  user: {
    type: 'many2one',
    widget: 'many2many_tags',
    label: 'Responsible',
    help_text: 'Keep the projects these users are in charge of.',
    // The backend's `user` takes `null`: a project may have no one in charge.
    allowNull: true,
    nullLabel: 'Nobody',
    options: {
      fetch: searchUsers,
      resolve: userDisplayNames,
      relationDisplay: displayUser,
      permission: 'totem.user.read',
    },
  },
  contact: {
    type: 'many2one',
    widget: 'many2many_tags',
    label: 'Contact',
    help_text: 'Keep the projects for these contacts.',
    // The backend's `contact` takes `null`: a project may be for no one.
    allowNull: true,
    nullLabel: 'No contact',
    options: {
      fetch: searchContacts,
      resolve: contactDisplayNames,
      relationDisplay: displayContact,
      permission: 'totem.contact.read',
    },
  },
  status: {
    type: 'selection',
    widget: 'many2many_tags',
    label: 'Status',
    help_text: 'Keep the projects in these statuses.',
    options: { choices: [...PROJECT_STATUS_CHOICES] },
  },
  active: {
    type: 'boolean',
    label: 'Active',
    help_text: 'Keep the active projects, or the archived ones.',
  },
  has_account: {
    type: 'boolean',
    label: 'Has an account',
    help_text: 'Keep the projects that generated an account, or the others.',
  },
  // MOMENTS, both inclusive: the dates are stamped datetimes, and a `date`
  // filter would send a bare day -- midnight -- so "until the 16th" would drop
  // the projects started that day.
  date_start_from: {
    type: 'datetime',
    label: 'Started from',
    help_text: 'Projects that started running at or after this moment.',
  },
  date_start_to: {
    type: 'datetime',
    label: 'Started until',
    help_text: 'Projects that started running at or before this moment.',
  },
}

/** Its account, if any, follows: said before, since it changes more than the project. */
const ARCHIVE: SelectionAction<ProjectFilters> = {
  key: 'archive',
  label: 'Archive',
  icon: 'pi pi-inbox',
  severity: 'secondary',
  permission: 'totem.project.update',
  confirm: {
    header: 'Archive this project?',
    message: 'Its account, if it generated one, is archived with it.',
    accept: 'Archive',
  },
  reload: true,
  run: (filter) => toggleProjectsArchive(filter, false),
}

const RESTORE: SelectionAction<ProjectFilters> = {
  key: 'restore',
  label: 'Restore',
  icon: 'pi pi-replay',
  severity: 'secondary',
  permission: 'totem.project.update',
  reload: true,
  run: (filter) => toggleProjectsArchive(filter, true),
}

const isActive = (project: ProjectRow): boolean => project.active === true

/**
 * A selection action run on the records a card or a row holds: their ids as
 * the filter. `reload`, and no record answered: the route answers 204. Reads
 * `active`, hence in `extraFields` below.
 */
function onRecords(
  action: SelectionAction<ProjectFilters>,
  condition: (project: ProjectRow) => boolean,
): RecordAction<ProjectRow> {
  return {
    key: action.key,
    label: action.label,
    icon: action.icon,
    severity: action.severity,
    permission: action.permission,
    confirm: action.confirm,
    reload: true,
    condition,
    run: (projects) => action.run({ id: projects.map((project) => project.id) }),
  }
}

/** One move of the status, offered on a project stored in `from`. */
function moveStatus(
  action: Omit<RecordAction<ProjectRow>, 'condition' | 'run' | 'permission'>,
  from: ProjectStatus,
  to: ProjectStatus,
): RecordAction<ProjectRow> {
  return {
    ...action,
    permission: 'totem.project.update',
    condition: (project) => project.status === from,
    run: ([project]) => updateProject(project.id, { status: to }),
  }
}

const START = moveStatus(
  { key: 'start', label: 'Start Project', icon: 'pi pi-play', severity: 'info' },
  'created',
  'running',
)

const CLOSE = moveStatus(
  { key: 'close', label: 'Close Project', icon: 'pi pi-check', severity: 'success' },
  'running',
  'finished',
)

/** Confirmed: starting over clears both dates, which no action brings back. */
const RESET = moveStatus(
  {
    key: 'reset',
    label: 'Reset Project',
    icon: 'pi pi-undo',
    severity: 'secondary',
    confirm: {
      header: 'Reset this project?',
      message: 'It goes back to created, and its start and end dates are cleared.',
      accept: 'Reset',
    },
  },
  'finished',
  'created',
)

export const PROJECT_SOURCE = defineRecordSource<ProjectRow, ProjectFilters>({
  fetchPage: listProjects,
  filterFields: FILTER_FIELDS,
  // The backend's own default ordering.
  sortField: 'code',
  sortable: PROJECT_SORTABLE,
  // What the actions' conditions read, and the cards' footer, ticked or not.
  extraFields: ['active', 'status'],
  recordActions: [
    START,
    CLOSE,
    RESET,
    onRecords(ARCHIVE, isActive),
    onRecords(RESTORE, (project) => !isActive(project)),
  ],
  formActions: [
    START,
    CLOSE,
    RESET,
    forRecord(ARCHIVE, {
      condition: (project: ProjectDetail) => isActive(project),
      reread: fetchProject,
    }),
    forRecord(RESTORE, {
      condition: (project: ProjectDetail) => !isActive(project),
      reread: fetchProject,
    }),
  ],
})
