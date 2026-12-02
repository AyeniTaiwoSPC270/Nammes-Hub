import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import {
  ORDER_STATUSES,
  TRANSITION_PAIRS,
  MAX_QUANTITY,
  MAX_OPEN_UNPAID_ORDERS,
  RECEIPT_RETENTION_DAYS,
  canTransition,
  isOrderCode,
  normalisePhone,
  validateBooking,
  computeExpiresAt,
  isOrderExpired,
  formatNaira,
  isValidReceiptFile,
  csvCell,
  productionRows,
  buildProductionCsv,
  buildPickupCsv,
  buildAllOrdersCsv,
  variantCounts,
} from './merchRules.js'

const migration = readFileSync('supabase/migrations/20261201120000_merch.sql', 'utf8').replace(/\r\n/g, '\n')

describe('the shared rules and the database agree', () => {
  it('the SQL status check lists exactly ORDER_STATUSES', () => {
    const block = migration.match(/-- merch-statuses:start([\s\S]*?)-- merch-statuses:end/)?.[1]
    expect(block, 'the status block is missing from the merch migration').toBeTruthy()
    const listed = [...block.matchAll(/'([a-z_]+)'/g)].map((m) => m[1])
    expect(listed.sort()).toEqual([...ORDER_STATUSES].sort())
  })

  it('the SQL transition function lists exactly the allowed pairs', () => {
    const block = migration.match(/-- merch-transitions:start([\s\S]*?)-- merch-transitions:end/)?.[1]
    expect(block, 'the transition block is missing from the merch migration').toBeTruthy()
    const pairs = [...block.matchAll(/\(\s*'([a-z_]+)'\s*,\s*'([a-z_]+)'\s*\)/g)].map((m) => `${m[1]}>${m[2]}`)
    expect(pairs.sort()).toEqual(TRANSITION_PAIRS.map((p) => `${p.from}>${p.to}`).sort())
  })

  it('carries the same limits the spec decided', () => {
    expect(MAX_QUANTITY).toBe(10)
    expect(MAX_OPEN_UNPAID_ORDERS).toBe(5)
    expect(RECEIPT_RETENTION_DAYS).toBe(60)
    expect(migration).toContain('default 7')
    expect(migration).toContain('array[\'image/jpeg\', \'image/png\', \'image/webp\', \'application/pdf\']')
  })
})

describe('canTransition', () => {
  it('lets a student submit a receipt but not confirm their own payment', () => {
    expect(canTransition('booked', 'receipt_submitted', 'student')).toBe(true)
    expect(canTransition('receipt_submitted', 'paid', 'student')).toBe(false)
    expect(canTransition('receipt_submitted', 'paid', 'admin')).toBe(true)
  })

  it('stops a student cancel after payment', () => {
    expect(canTransition('booked', 'cancelled', 'student')).toBe(true)
    expect(canTransition('paid', 'cancelled', 'student')).toBe(false)
    expect(canTransition('paid', 'cancelled', 'admin')).toBe(true)
  })

  it('keeps the final statuses final', () => {
    for (const from of ['collected', 'cancelled', 'expired']) {
      for (const to of ORDER_STATUSES) expect(canTransition(from, to)).toBe(false)
    }
  })

  it('rejects an unknown status instead of guessing', () => {
    expect(canTransition('booked', 'shipped')).toBe(false)
    expect(canTransition(undefined, 'paid')).toBe(false)
  })
})

describe('Nigerian phone numbers', () => {
  it('folds every form a student actually types to the local 11-digit number', () => {
    expect(normalisePhone('0803 123 4567')).toBe('08031234567')
    expect(normalisePhone('0803-123-4567')).toBe('08031234567')
    expect(normalisePhone('+234 803 123 4567')).toBe('08031234567')
    expect(normalisePhone('2348031234567')).toBe('08031234567')
    expect(normalisePhone('8031234567')).toBe('08031234567')
  })

  it('refuses a landline, a short number and a lettered string', () => {
    expect(normalisePhone('01 234 5678')).toBe('')
    expect(normalisePhone('0803 123 456')).toBe('')
    expect(normalisePhone('0803 123 4567x')).toBe('08031234567')
    expect(normalisePhone('not a phone')).toBe('')
    expect(normalisePhone('')).toBe('')
  })
})

describe('booking validation', () => {
  const valid = { quantity: 1, fullName: 'Ada Obi', phone: '08031234567' }

  it('accepts a normal booking', () => {
    expect(validateBooking(valid)).toBeNull()
    expect(validateBooking({ ...valid, quantity: MAX_QUANTITY })).toBeNull()
  })

  it('refuses zero, fractions, more than the cap and the per-person limit', () => {
    expect(validateBooking({ ...valid, quantity: 0 })).toMatch(/at least one/)
    expect(validateBooking({ ...valid, quantity: 1.5 })).toMatch(/at least one/)
    expect(validateBooking({ ...valid, quantity: MAX_QUANTITY + 1 })).toMatch(/at most 10/)
    expect(validateBooking({ ...valid, maxPerPerson: 1, quantity: 2 })).toMatch(/limited to 1/)
  })

  it('requires a name and a usable phone', () => {
    expect(validateBooking({ ...valid, fullName: ' A ' })).toMatch(/name/)
    expect(validateBooking({ ...valid, phone: '12345' })).toMatch(/Nigerian mobile/)
  })

  it('keeps a name at 120 characters', () => {
    expect(validateBooking({ ...valid, fullName: 'a'.repeat(121) })).toMatch(/120/)
  })
})

describe('expiry', () => {
  it('is seven days after booking by default', () => {
    const at = '2026-12-01T10:00:00.000Z'
    expect(computeExpiresAt(at)).toBe('2026-12-08T10:00:00.000Z')
    expect(computeExpiresAt(at, 3)).toBe('2026-12-04T10:00:00.000Z')
  })

  it('clamps a nonsensical number of days rather than producing an already-dead order', () => {
    const at = '2026-12-01T10:00:00.000Z'
    expect(computeExpiresAt(at, 0)).toBe('2026-12-02T10:00:00.000Z')
    expect(computeExpiresAt(at, 999)).toBe('2027-01-30T10:00:00.000Z')
    expect(computeExpiresAt('not a date')).toBeNull()
  })

  it('only a Booked order can be expired', () => {
    const order = { status: 'booked', expires_at: '2026-12-01T00:00:00.000Z' }
    expect(isOrderExpired(order, Date.parse('2026-12-02T00:00:00.000Z'))).toBe(true)
    expect(isOrderExpired({ ...order, status: 'receipt_submitted' }, Date.parse('2026-12-02T00:00:00.000Z'))).toBe(false)
    expect(isOrderExpired(order, Date.parse('2026-11-30T00:00:00.000Z'))).toBe(false)
  })
})

describe('formatting and files', () => {
  it('formats naira with grouping and no decimals', () => {
    expect(formatNaira(0)).toBe('₦0')
    expect(formatNaira(9500)).toBe('₦9,500')
    expect(formatNaira(1234567)).toBe('₦1,234,567')
    expect(formatNaira('2500')).toBe('₦2,500')
    expect(formatNaira(undefined)).toBe('₦0')
  })

  it('accepts exactly the four receipt types up to 5 MB', () => {
    expect(isValidReceiptFile({ type: 'image/jpeg', size: 1024 })).toBe(true)
    expect(isValidReceiptFile({ type: 'application/pdf', size: 1024 })).toBe(true)
    expect(isValidReceiptFile({ type: 'image/gif', size: 1024 })).toBe(false)
    expect(isValidReceiptFile({ type: 'image/png', size: 5 * 1024 * 1024 + 1 })).toBe(false)
    expect(isValidReceiptFile(null)).toBe(false)
  })

  it('validates the order code shown to students', () => {
    expect(isOrderCode('NMH-7K3Q')).toBe(true)
    expect(isOrderCode('nmh-7k3q')).toBe(true)
    expect(isOrderCode('NMH-0O1I')).toBe(false)
    expect(isOrderCode('NMH-7K3')).toBe(false)
    expect(isOrderCode('')).toBe(false)
  })
})

describe('CSV', () => {
  const order = {
    order_code: 'NMH-7K3Q',
    created_at: '2026-12-01T10:00:00Z',
    status: 'paid',
    full_name: 'Ada Obi',
    phone: '08031234567',
    item_name: 'Hoodie',
    variant_label: 'L / Black',
    quantity: 2,
    total_ngn: 25000,
    receipt_submitted_at: '2026-12-01T11:00:00Z',
    paid_at: '2026-12-01T12:00:00Z',
    ready_at: null,
    collected_at: null,
    expires_at: '2026-12-08T10:00:00Z',
    cancel_reason: null,
    reject_reason: null,
  }

  it('quotes commas, quotes and newlines', () => {
    expect(csvCell('Hoodie, large')).toBe('"Hoodie, large"')
    expect(csvCell('He said "no"')).toBe('"He said ""no"""')
    expect(csvCell('line\nbreak')).toBe('"line\nbreak"')
    expect(csvCell('plain')).toBe('plain')
  })

  it('defuses a spreadsheet formula in a student-authored name', () => {
    expect(csvCell('=HYPERLINK("http://evil")')).toBe(`"'=HYPERLINK(""http://evil"")"`)
    expect(csvCell('+2348031234567')).toBe(`'+2348031234567`)
    expect(csvCell('@SUM(A1)')).toBe(`'@SUM(A1)`)
  })

  it('aggregates paid quantities per item and variant only', () => {
    const rows = productionRows([
      order,
      { ...order, status: 'ready', quantity: 1 },
      { ...order, status: 'booked', quantity: 9 },
      { ...order, status: 'collected', variant_label: 'M / Black', quantity: 3 },
    ])
    expect(rows).toEqual([
      { item_name: 'Hoodie', variant_label: 'L / Black', quantity: 3 },
      { item_name: 'Hoodie', variant_label: 'M / Black', quantity: 3 },
    ])
    expect(buildProductionCsv([order])).toContain('Item,Variant,Quantity')
  })

  it('lists only Paid and Ready orders for pickup, sorted by name', () => {
    const csv = buildPickupCsv([
      order,
      { ...order, order_code: 'NMH-2222', full_name: 'Zara', status: 'booked' },
      { ...order, order_code: 'NMH-3333', full_name: 'Bola', status: 'ready' },
    ])
    expect(csv).toContain('Bola')
    expect(csv).toContain('Ada Obi')
    expect(csv).not.toContain('Zara')
    expect(csv.indexOf('Ada Obi')).toBeLessThan(csv.indexOf('NMH-3333'))
  })

  it('exports every order with its status and timestamps', () => {
    const csv = buildAllOrdersCsv([order])
    expect(csv).toContain('Order code,Booked at,Status')
    expect(csv).toContain('NMH-7K3Q')
    expect(csv).toContain('2026-12-01T12:00:00Z')
  })
})

describe('variantCounts', () => {
  it('counts quantities by status for one variant only', () => {
    const item = 'item-1'
    const variant = 'variant-1'
    const orders = [
      { item_id: item, variant_id: variant, status: 'booked', quantity: 2 },
      { item_id: item, variant_id: variant, status: 'paid', quantity: 1 },
      { item_id: item, variant_id: 'variant-2', status: 'paid', quantity: 9 },
      { item_id: 'item-2', variant_id: variant, status: 'paid', quantity: 9 },
    ]
    expect(variantCounts(orders, item, variant)).toMatchObject({ booked: 2, paid: 1, ready: 0, collected: 0 })
  })
})
