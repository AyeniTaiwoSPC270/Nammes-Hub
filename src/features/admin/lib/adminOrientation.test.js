import { describe, expect, it } from 'vitest'
import { ORIENTATION_KEY, dismissOrientation, isOrientationDismissed, orientationSteps } from './adminOrientation'

const memoryStorage = () => {
  const map = new Map()
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) }
}
const throwingStorage = () => ({
  getItem() { throw new Error('blocked') },
  setItem() { throw new Error('blocked') },
})

describe('orientationSteps', () => {
  it('has six steps with unique ids', () => {
    const steps = orientationSteps({ isOwner: false })
    expect(steps).toHaveLength(6)
    expect(new Set(steps.map((s) => s.id)).size).toBe(6)
  })

  it('sends only the owner to the broadcast screen, because only the owner can send one', () => {
    const owner = orientationSteps({ isOwner: true }).find((s) => s.id === 'broadcast')
    const admin = orientationSteps({ isOwner: false }).find((s) => s.id === 'broadcast')
    expect(owner.href).toBe('/admin/broadcasts')
    expect(admin.href).toBeUndefined()
    expect(admin.text).toMatch(/only the owner/i)
  })

  it('links only to screens that exist as admin sections', async () => {
    const { ADMIN_SECTIONS } = await import('./adminSections')
    const paths = new Set(ADMIN_SECTIONS.map((s) => s.path))
    for (const step of orientationSteps({ isOwner: true })) {
      if (step.href?.startsWith('/')) expect(paths.has(step.href), step.href).toBe(true)
    }
  })

  it('marks every off-site link as external', () => {
    for (const step of orientationSteps({ isOwner: true })) {
      if (step.href && !step.href.startsWith('/')) expect(step.external).toBe(true)
    }
  })
})

describe('dismissal', () => {
  it('starts undismissed and remembers a dismissal', () => {
    const storage = memoryStorage()
    expect(isOrientationDismissed(storage)).toBe(false)
    dismissOrientation(storage)
    expect(storage.getItem(ORIENTATION_KEY)).toBe('1')
    expect(isOrientationDismissed(storage)).toBe(true)
  })

  it('does not throw when storage is blocked, and shows the card', () => {
    const storage = throwingStorage()
    expect(() => dismissOrientation(storage)).not.toThrow()
    expect(isOrientationDismissed(storage)).toBe(false)
  })
})
