import { describe, expect, it } from 'vitest'
import { MERCH_TEMPLATE_IDS, merchEmailEvent, merchDedupeKey, merchEmailContent } from './merchEmails.js'

const order = {
  order_code: 'NMH-7K3Q',
  status: 'booked',
  item_name: 'Department hoodie',
  variant_label: 'L / Black',
  quantity: 2,
  total_ngn: 25000,
  full_name: 'Ada Obi',
  expires_at: '2026-12-08T10:00:00.000Z',
  reject_reason: null,
  cancel_reason: null,
}

const item = {
  pickup_note: 'Pick up at the Metallurgy lab, 10am–2pm.',
  payment_instructions: 'Zenith Bank\nNAMMES UNILAG\n0123456789',
}

describe('merchEmailEvent', () => {
  it('maps each status that emails to an event', () => {
    expect(merchEmailEvent(order)).toBe('booked')
    expect(merchEmailEvent({ ...order, status: 'paid' })).toBe('paid')
    expect(merchEmailEvent({ ...order, status: 'ready' })).toBe('ready')
    expect(merchEmailEvent({ ...order, status: 'cancelled' })).toBe('cancelled')
    expect(merchEmailEvent({ ...order, status: 'expired' })).toBe('expired')
  })

  it('turns a rejected receipt into its own event, not a second booking email', () => {
    expect(merchEmailEvent({ ...order, reject_reason: 'The amount did not match.' })).toBe('receipt_rejected')
  })

  it('stays silent for the statuses that only need a badge', () => {
    expect(merchEmailEvent({ ...order, status: 'receipt_submitted' })).toBeNull()
    expect(merchEmailEvent({ ...order, status: 'collected' })).toBeNull()
  })
})

describe('merchDedupeKey', () => {
  it('includes the recipient, because email_outbox.dedupe_key is unique', () => {
    expect(merchDedupeKey('order-1', 'paid', 'ada@example.com')).toBe('merch:order-1:paid:ada@example.com')
    expect(merchDedupeKey('order-1', 'paid', 'bola@example.com')).not.toBe(
      merchDedupeKey('order-1', 'paid', 'ada@example.com'),
    )
  })
})

describe('merchEmailContent', () => {
  it('gives a booked email the code, total, instructions and expiry', () => {
    const content = merchEmailContent({ event: 'booked', order, item })
    const text = content.blocks.map((b) => b.text).filter(Boolean).join('\n')
    expect(content.subject).toBe('Order NMH-7K3Q booked')
    expect(text).toContain('₦25,000')
    expect(text).toContain('Department hoodie')
    expect(text).toContain('NMH-7K3Q')
    expect(text).toContain('Zenith Bank')
    expect(text).toContain('8 Dec 2026')
  })

  it('puts the pickup note in a paid and a ready email', () => {
    for (const event of ['paid', 'ready']) {
      const content = merchEmailContent({ event, order: { ...order, status: event }, item })
      expect(content.blocks.some((b) => String(b.text).includes('Metallurgy lab'))).toBe(true)
    }
  })

  it('shows the admin reason when a receipt is rejected', () => {
    const content = merchEmailContent({
      event: 'receipt_rejected',
      order: { ...order, reject_reason: 'The transfer was ₦20,000, not ₦25,000.' },
      item,
    })
    expect(content.blocks.some((b) => String(b.text).includes('₦20,000'))).toBe(true)
    expect(content.blocks.some((b) => b.type === 'button' && b.url.includes('NMH-7K3Q'))).toBe(true)
  })

  it('tells a cancelled order that stock was released', () => {
    const content = merchEmailContent({
      event: 'cancelled',
      order: { ...order, status: 'cancelled', cancel_reason: 'The drop was closed.' },
      item,
    })
    expect(content.blocks.some((b) => String(b.text).includes('drop was closed'))).toBe(true)
    expect(content.blocks.some((b) => String(b.text).includes('released'))).toBe(true)
  })

  it('treats cancelled and expired as one template with different words', () => {
    expect(MERCH_TEMPLATE_IDS.cancelled).toBe(MERCH_TEMPLATE_IDS.expired)
    const content = merchEmailContent({ event: 'expired', order: { ...order, status: 'expired' }, item })
    expect(content.subject).toBe('Order NMH-7K3Q expired')
    expect(content.blocks.some((b) => String(b.text).includes('released'))).toBe(true)
  })

  it('never needs a missing item to crash the email', () => {
    const content = merchEmailContent({ event: 'paid', order, item: null })
    expect(content.subject).toBe('Payment confirmed for NMH-7K3Q')
    expect(content.blocks.length).toBeGreaterThan(0)
  })

  it('returns null for an event it does not know', () => {
    expect(merchEmailContent({ event: 'shipped', order, item })).toBeNull()
  })
})
