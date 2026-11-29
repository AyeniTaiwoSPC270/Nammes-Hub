import { describe, expect, it } from 'vitest'
import { SPORT_LAYOUT } from '../../../lib/sportLayout'
import { SPORT_LAYOUT_BODIES } from './index'

describe('layout bodies', () => {
  it('has a component for every layout id and no spare ids', () => {
    expect(Object.keys(SPORT_LAYOUT_BODIES).sort()).toEqual([...new Set(Object.values(SPORT_LAYOUT))].sort())
  })

  it('gives every body a component', () => {
    for (const [layout, Body] of Object.entries(SPORT_LAYOUT_BODIES)) {
      expect(typeof Body, `${layout} is not a component`).toBe('function')
    }
  })
})
