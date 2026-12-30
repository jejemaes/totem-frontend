import { describe, expect, it } from 'vitest'

import { viewTypeFromQuery, viewTypeQuery } from './viewSwitcher'

describe('viewTypeFromQuery', () => {
  it('reads the view asked for', () => {
    expect(viewTypeFromQuery({ view_type: 'chart' })).toBe('chart')
    expect(viewTypeFromQuery({ view_type: 'list', page: '2' })).toBe('list')
  })

  it.each([{}, { view_type: 'kanban' }, { view_type: null }, { view_type: '' }])(
    'falls back to the first view for %j',
    (query) => {
      expect(viewTypeFromQuery(query)).toBe('list')
    },
  )

  it('takes the first of a repeated key', () => {
    expect(viewTypeFromQuery({ view_type: ['chart', 'list'] })).toBe('chart')
  })

  it('never answers a view the page does not offer', () => {
    expect(viewTypeFromQuery({ view_type: 'chart' }, ['list'])).toBe('list')
    expect(viewTypeFromQuery({ view_type: 'card' }, ['list', 'chart'])).toBe('list')
  })

  it('reads the card view on a page that has one', () => {
    expect(viewTypeFromQuery({ view_type: 'card' }, ['list', 'card'])).toBe('card')
  })
})

describe('viewTypeQuery', () => {
  it('switches the view and goes back to the first page', () => {
    expect(viewTypeQuery({ view_type: 'list', page: '3', page_size: '50' }, 'card')).toEqual({
      view_type: 'card',
    })
  })

  it('keeps the filters and the ordering', () => {
    const query = { search: 'rent', status: ['draft', 'done'], ordering: '-date', page: '2' }
    expect(viewTypeQuery(query, 'chart')).toEqual({
      search: 'rent',
      status: ['draft', 'done'],
      ordering: '-date',
      view_type: 'chart',
    })
  })

  it('writes the view on a query that had none', () => {
    expect(viewTypeQuery({}, 'list')).toEqual({ view_type: 'list' })
  })
})
