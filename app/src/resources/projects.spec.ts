import { describe, expect, it } from 'vitest'

import { projectStatusLabel } from './projects'

describe('projectStatusLabel', () => {
  it('labels a known status, and falls back to the raw value', () => {
    expect(projectStatusLabel('running')).toBe('Running')
    expect(projectStatusLabel('paused')).toBe('paused')
    expect(projectStatusLabel(undefined)).toBe('')
  })
})
