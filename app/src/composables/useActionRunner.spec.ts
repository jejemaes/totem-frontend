import { effectScope } from 'vue'
import { describe, expect, it, vi } from 'vitest'

import { ApiError, NON_FIELD } from '@/api/client'
import { ActionCancelled, type Confirmation, type RecordAction } from '@/components/actions/actions'

import {
  humanizeField,
  namedRefusal,
  useActionRunner,
  type ActionRunner,
  type ActionRunnerOptions,
  type AskConfirmation,
} from './useActionRunner'

type Doc = { id: string; state: string }

const doc: Doc = { id: '1', state: 'draft' }

/** A promise whose settlement the test controls. */
function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

/** Runs the composable in a bare scope -- no component, no PrimeVue. */
function mount(ask: AskConfirmation = async () => true, options: ActionRunnerOptions = {}) {
  const scope = effectScope()
  let runner!: ActionRunner
  scope.run(() => {
    runner = useActionRunner(ask, options)
  })
  return { runner, scope }
}

function action(extra: Partial<RecordAction<Doc>> = {}): RecordAction<Doc> {
  return { key: 'publish', label: 'Publish', run: vi.fn(), ...extra }
}

describe('useActionRunner', () => {
  it('runs on the records and hands back what run returned', async () => {
    const published = { ...doc, state: 'published' }
    const run = vi.fn(async () => published)
    const { runner } = mount()

    const outcome = await runner.execute(action({ run }), [doc])

    expect(run).toHaveBeenCalledWith([doc])
    expect(outcome).toEqual({ status: 'done', result: published })
    expect(runner.running.value).toBeNull()
  })

  it('marks the action busy while it runs, and ignores a second one', async () => {
    const pending = deferred<void>()
    const other = vi.fn()
    const { runner } = mount()

    const first = runner.execute(action({ run: () => pending.promise }), [doc])
    expect(runner.running.value).toBe('publish')
    expect(await runner.execute(action({ key: 'other', run: other }), [doc])).toEqual({
      status: 'skipped',
    })
    expect(other).not.toHaveBeenCalled()

    pending.resolve()
    expect((await first).status).toBe('done')
    expect(runner.running.value).toBeNull()
  })

  it('asks first, and runs nothing when declined', async () => {
    const ask = vi.fn(async () => false)
    const run = vi.fn()
    const { runner } = mount(ask)
    const confirm = { header: 'Publish?', message: 'It goes live.' }

    expect(await runner.execute(action({ run, confirm }), [doc])).toEqual({ status: 'skipped' })
    expect(ask).toHaveBeenCalledWith(confirm)
    expect(run).not.toHaveBeenCalled()
  })

  it('builds the question from the records when it names them', async () => {
    const ask = vi.fn(async () => true)
    const { runner } = mount(ask)
    const confirm = (records: Doc[]): Confirmation => ({
      header: 'Publish?',
      message: `${records[0].id} goes live.`,
    })

    await runner.execute(action({ confirm }), [doc])
    expect(ask).toHaveBeenCalledWith({ header: 'Publish?', message: '1 goes live.' })
  })

  it('skips, with no refusal, a run the user backed out of', async () => {
    const { runner } = mount()
    const outcome = await runner.execute(
      action({ run: () => Promise.reject(new ActionCancelled()) }),
      [doc],
    )
    expect(outcome).toEqual({ status: 'skipped' })
    expect(runner.error.value).toBeNull()
    expect(runner.running.value).toBeNull()
  })

  it('does not ask an action without a confirmation', async () => {
    const ask = vi.fn(async () => true)
    const { runner } = mount(ask)
    await runner.execute(action(), [doc])
    expect(ask).not.toHaveBeenCalled()
  })

  it('shows the refusal of the backend, the non-field one first', async () => {
    const { runner } = mount()

    const refused = new ApiError('Validation error.', 422, { [NON_FIELD]: 'Already published.' })
    expect(await runner.execute(action({ run: () => Promise.reject(refused) }), [doc])).toEqual({
      status: 'failed',
    })
    expect(runner.error.value).toBe('Already published.')

    await runner.execute(action({ run: () => Promise.reject(new ApiError('Forbidden.', 403)) }), [
      doc,
    ])
    expect(runner.error.value).toBe('Forbidden.')
  })

  it('keeps the per-field messages apart, for a form to put on its fields', async () => {
    const { runner } = mount()

    const refused = new ApiError('Required to confirm the expense.', 422, {
      date: 'Required to confirm the expense.',
    })
    await runner.execute(action({ run: () => Promise.reject(refused) }), [doc])
    expect(runner.fieldErrors.value).toEqual({ date: 'Required to confirm the expense.' })
    // The banner still says it: the container may have no such field.
    expect(runner.error.value).toBe('Required to confirm the expense.')

    const mixed = new ApiError('x', 422, { [NON_FIELD]: 'Already published.', name: 'Too long.' })
    await runner.execute(action({ run: () => Promise.reject(mixed) }), [doc])
    expect(runner.fieldErrors.value).toEqual({ name: 'Too long.' })

    await runner.execute(action(), [doc])
    expect(runner.fieldErrors.value).toEqual({})
  })

  it('names the action on any other failure, and clears it on the next run', async () => {
    const { runner } = mount()

    await runner.execute(action({ run: () => Promise.reject(new TypeError('x')) }), [doc])
    expect(runner.error.value).toBe('Could not run “Publish”.')

    await runner.execute(action(), [doc])
    expect(runner.error.value).toBeNull()
  })

  it('skips the follow-up once its container is gone', async () => {
    const pending = deferred<Doc>()
    const { runner, scope } = mount()

    const outcome = runner.execute(action({ run: () => pending.promise }), [doc])
    scope.stop()
    pending.resolve(doc)

    expect(await outcome).toEqual({ status: 'skipped' })
  })

  it('hands a selection action its filter as is', async () => {
    const run = vi.fn()
    const { runner } = mount()
    const filter = { id: ['1', '2'] }

    expect(await runner.execute({ key: 'export', label: 'Export', run }, filter)).toEqual({
      status: 'done',
      result: undefined,
    })
    expect(run).toHaveBeenCalledWith(filter)
  })

  it('runs nothing on an empty set', async () => {
    const run = vi.fn()
    const { runner } = mount()
    expect(await runner.execute(action({ run }), [])).toEqual({ status: 'skipped' })
    expect(run).not.toHaveBeenCalled()
  })
})

/** What the backend answers a bulk confirm missing four fields: one message, four times. */
const BULK_REFUSAL = new ApiError('Required. Required. Required.', 422, {
  name: 'Required to confirm the expense.',
  date: 'Required to confirm the expense.',
  amount_subtotal: 'Required to confirm the expense.',
})

describe('naming the refused fields', () => {
  it('humanizes an API name', () => {
    expect(humanizeField('amount_subtotal')).toBe('Amount subtotal')
    expect(humanizeField('date')).toBe('Date')
  })

  it('says a shared message once, naming every field, in the order given', () => {
    expect(
      namedRefusal(
        { name: 'Required.', date: 'Must be past.', amount: 'Required.' },
        humanizeField,
      ),
    ).toBe('Name, Amount: Required. Date: Must be past.')
  })

  it('names the fields in a container, by the labels it lends', async () => {
    const labels: Record<string, string> = { amount_subtotal: 'Subtotal' }
    const { runner } = mount(undefined, {
      labelOf: (field) => labels[field] ?? humanizeField(field),
    })
    await runner.execute(action({ run: () => Promise.reject(BULK_REFUSAL) }), [doc])
    expect(runner.error.value).toBe('Name, Date, Subtotal: Required to confirm the expense.')
    expect(runner.fieldErrors.value).toEqual(BULK_REFUSAL.fields)
  })

  it('keeps the bare message in a form, whose fields show their own', async () => {
    const { runner } = mount()
    await runner.execute(action({ run: () => Promise.reject(BULK_REFUSAL) }), [doc])
    expect(runner.error.value).toBe('Required. Required. Required.')
  })

  it('prefers what the backend could not attach to a field', async () => {
    const { runner } = mount(undefined, { labelOf: humanizeField })
    const refused = new ApiError('Validation error.', 422, {
      [NON_FIELD]: 'Already confirmed.',
      date: 'Required.',
    })
    await runner.execute(action({ run: () => Promise.reject(refused) }), [doc])
    expect(runner.error.value).toBe('Already confirmed.')
  })
})
