import { describe, it, expect, vi } from 'vitest'
import { runUndoable } from './undoable'

function fakeToast() {
  let options = null
  return {
    info: vi.fn((message, opts) => {
      options = { message, ...opts }
    }),
    success: vi.fn(),
    error: vi.fn(),
    get options() {
      return options
    },
  }
}

describe('runUndoable', () => {
  it('performs the action before offering undo', async () => {
    const order = []
    const toast = fakeToast()
    await runUndoable({
      toast,
      message: 'Event deleted.',
      perform: async () => order.push('perform'),
      undo: async () => order.push('undo'),
    })
    expect(order).toEqual(['perform'])
    expect(toast.info).toHaveBeenCalledWith('Event deleted.', expect.objectContaining({ actionLabel: 'Undo' }))
  })

  it('uses an 8 second window by default', async () => {
    const toast = fakeToast()
    await runUndoable({ toast, message: 'Gone.', perform: async () => {}, undo: async () => {} })
    expect(toast.options.duration).toBe(8000)
    expect(toast.options.sticky).toBe(true)
  })

  it('restores exactly once when Undo is pressed twice', async () => {
    const toast = fakeToast()
    const undo = vi.fn(async () => {})
    await runUndoable({ toast, message: 'Gone.', perform: async () => {}, undo })
    await toast.options.onAction()
    await toast.options.onAction()
    expect(undo).toHaveBeenCalledTimes(1)
    expect(toast.success).toHaveBeenCalledWith('Restored.')
  })

  it('reports a failed restore and leaves the button usable', async () => {
    const toast = fakeToast()
    const undo = vi.fn().mockRejectedValueOnce(new Error('Network down')).mockResolvedValueOnce(undefined)
    await runUndoable({ toast, message: 'Gone.', perform: async () => {}, undo })
    await toast.options.onAction()
    expect(toast.error).toHaveBeenCalledWith('Network down')
    await toast.options.onAction()
    expect(undo).toHaveBeenCalledTimes(2)
    expect(toast.success).toHaveBeenCalledWith('Restored.')
  })

  it('never shows the toast when the action itself failed', async () => {
    const toast = fakeToast()
    await expect(
      runUndoable({
        toast,
        message: 'Gone.',
        perform: async () => {
          throw new Error('Refused')
        },
        undo: async () => {},
      }),
    ).rejects.toThrow('Refused')
    expect(toast.info).not.toHaveBeenCalled()
  })
})
