import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { ORDER_STATUSES } from '../../api/_lib/merchRules.js'
import { MERCH_STATUS_META, statusMeta, studentNextStep, canStudentCancel, merchAvailability } from './merchStatus.js'

const indexHtml = readFileSync('index.html', 'utf8')
const icons = indexHtml.match(/icon_names=([^&"]+)/)?.[1]?.split(',') ?? []

describe('merch status metadata', () => {
  it('covers every status the rules allow, and nothing else', () => {
    expect(Object.keys(MERCH_STATUS_META).sort()).toEqual([...ORDER_STATUSES].sort())
  })

  it('uses only icons the icon font actually loads', () => {
    for (const meta of Object.values(MERCH_STATUS_META)) expect(icons).toContain(meta.icon)
  })

  it('falls back to a label rather than rendering blank for an unknown status', () => {
    expect(statusMeta('shipped').label).toBe('Booked')
  })

  it('tells the student what to do next', () => {
    expect(studentNextStep({ status: 'booked' })).toMatch(/upload/i)
    expect(studentNextStep({ status: 'booked', reject_reason: 'No match' })).toMatch(/new receipt/i)
    expect(studentNextStep({ status: 'paid' })).toMatch(/confirmed/i)
    expect(studentNextStep({ status: 'collected' })).toMatch(/collected/i)
    expect(studentNextStep(null)).toBeNull()
  })

  it('calls a pre-order closed once the deadline passes, even if it is still live', () => {
    const item = {
      sale_mode: 'preorder',
      preorder_closes_at: '2026-12-01T10:00:00Z',
      merch_variants: [{ stock: null }],
    }
    expect(merchAvailability(item, Date.parse('2026-12-02T10:00:00Z')).soldOut).toBe(true)
    expect(merchAvailability(item, Date.parse('2026-11-30T10:00:00Z')).soldOut).toBe(false)
  })

  it('calls counted stock sold out only when every choice is counted to zero', () => {
    const item = { sale_mode: 'stock', merch_variants: [{ stock: 0 }, { stock: 2 }] }
    expect(merchAvailability(item).soldOut).toBe(false)
    expect(merchAvailability({ ...item, merch_variants: [{ stock: 0 }, { stock: 0 }] }).soldOut).toBe(true)
    // A pre-order variant with no count is unlimited, not sold out. A live deadline is part of the
    // fixture: a pre-order with no deadline at all is correctly closed.
    expect(
      merchAvailability({
        ...item,
        sale_mode: 'preorder',
        preorder_closes_at: '2027-01-01T00:00:00Z',
        merch_variants: [{ stock: 0 }, { stock: null }],
      }).soldOut,
    ).toBe(false)
  })

  it('only lets a student cancel before payment', () => {
    expect(canStudentCancel('booked')).toBe(true)
    expect(canStudentCancel('receipt_submitted')).toBe(true)
    expect(canStudentCancel('paid')).toBe(false)
    expect(canStudentCancel('ready')).toBe(false)
  })
})
