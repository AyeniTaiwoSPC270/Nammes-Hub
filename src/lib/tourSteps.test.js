import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { CAROUSEL_SLIDES, STUDENT_SPOTLIGHT_STEPS, EXEC_SPOTLIGHT_STEPS, spotlightStepsFor } from './tourSteps'

const navbar = readFileSync('src/components/Navbar.jsx', 'utf8')

const ALL_STEPS = [...STUDENT_SPOTLIGHT_STEPS, ...EXEC_SPOTLIGHT_STEPS]

describe('first-run tour steps', () => {
  it('has the four student stops and three exec stops', () => {
    expect(STUDENT_SPOTLIGHT_STEPS).toHaveLength(4)
    expect(EXEC_SPOTLIGHT_STEPS).toHaveLength(3)
    expect(CAROUSEL_SLIDES).toHaveLength(3)
  })

  it('picks the exec list only for an admin', () => {
    expect(spotlightStepsFor(true)).toBe(EXEC_SPOTLIGHT_STEPS)
    expect(spotlightStepsFor(false)).toBe(STUDENT_SPOTLIGHT_STEPS)
  })

  it('keeps every step short enough to be a tour, not an article', () => {
    for (const step of ALL_STEPS) {
      expect(step.body.split(/\s+/).length, `too long: ${step.heading}`).toBeLessThanOrEqual(25)
    }
  })

  // The spotlight only finds a node with a matching data-tour. A renamed nav group would otherwise
  // leave the tour silently stuck on a step with no hole, which is the same class of bug as an
  // unregistered icon.
  it('targets a data-tour attribute that Navbar actually renders', () => {
    for (const step of ALL_STEPS) {
      // Groups carry `dataTour: 'nav-practice'`; the account trigger is JSX `data-tour="nav-account"`.
      const rendered = new RegExp(`(dataTour: '${step.target}'|data-tour="${step.target}")`)
      expect(rendered.test(navbar), `missing data-tour="${step.target}"`).toBe(true)
    }
  })

  it('has a call to action on every step', () => {
    for (const step of ALL_STEPS) expect(step.cta).toBeTruthy()
  })
})
