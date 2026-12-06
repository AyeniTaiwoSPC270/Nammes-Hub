import { describe, it, expect, vi } from 'vitest'
import { changedFields, writeAudit, recordAdminAction } from './audit.js'

function fakeClient(result = { error: null }) {
  const insert = vi.fn(async () => result)
  const from = vi.fn(() => ({ insert }))
  return { from, insert }
}

describe('changedFields', () => {
  it('keeps only changed keys, with their old and new values', () => {
    const change = changedFields({ is_disabled: false, name: 'Ada' }, { is_disabled: true, name: 'Ada' })
    expect(change).toEqual({ before: { is_disabled: false }, after: { is_disabled: true } })
  })

  it('records an added key and a removed key', () => {
    expect(changedFields({}, { present: true })).toEqual({ before: { present: null }, after: { present: true } })
    expect(changedFields({ present: true }, {})).toEqual({ before: { present: true }, after: { present: null } })
  })

  it('is null when nothing changed', () => {
    expect(changedFields({ a: 1 }, { a: 1 })).toBeNull()
    expect(changedFields(null, null)).toBeNull()
  })
})

describe('writeAudit', () => {
  it('stringifies the entity id and stores the diff', async () => {
    const client = fakeClient()
    await writeAudit(client, {
      actor: '00000000-0000-4000-8000-000000000001',
      action: 'delete-user',
      entity: 'auth.users',
      entityId: 42,
      before: { present: true },
      after: { present: false },
    })
    expect(client.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        actor: '00000000-0000-4000-8000-000000000001',
        action: 'delete-user',
        entity: 'auth.users',
        entity_id: '42',
        before: { present: true },
        after: { present: false },
      }),
    )
  })

  it('does not throw when the ledger write fails', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const client = fakeClient({ error: { message: 'ledger down' } })
    await expect(
      writeAudit(client, { action: 'x', entity: 'y', entityId: 1, before: {}, after: { a: 1 } }),
    ).resolves.toBeUndefined()
    expect(spy).toHaveBeenCalled()
    spy.mockRestore()
  })

  it('does not throw when the client itself throws', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const client = { from: () => { throw new Error('offline') } }
    await expect(writeAudit(client, { action: 'x', entity: 'y' })).resolves.toBeUndefined()
    spy.mockRestore()
  })

  it('takes the actor from the caller, never the body', async () => {
    const client = fakeClient()
    await recordAdminAction(client, { user: { id: 'actor-id' } }, { action: 'a', entity: 'b', before: {}, after: { x: 1 } })
    expect(client.insert).toHaveBeenCalledWith(expect.objectContaining({ actor: 'actor-id' }))
  })
})
