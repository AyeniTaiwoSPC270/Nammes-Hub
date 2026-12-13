// Five journeys that guard the paths a student hits first. Smoke, not a matrix: no animation assertions, no live
// network. Anything that would reach Supabase or /api is intercepted so a run needs nothing but the built bundle.
import { test, expect } from '@playwright/test'

// Nothing outside localhost may answer. Supabase and the API both resolve to a refusal, so a page that waits on data
// shows its empty or error state instead of hanging on a DNS lookup in CI.
test.beforeEach(async ({ page }) => {
  await page.route(/^https?:\/\/(?!localhost)/, (route) => route.abort())
  await page.route('**/api/**', (route) =>
    route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: 'Game not found' }) }),
  )
})

function collectPageErrors(page) {
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  return errors
}

test('home loads the app shell', async ({ page }) => {
  // The hero text is content from the database, so with the network closed it is empty by design. The shell is what a
  // broken bundle or a failed lazy chunk would take down: header, navigation, footer, and no uncaught error.
  const errors = collectPageErrors(page)
  await page.goto('/')
  await expect(page).toHaveTitle(/NAMMES/)
  await expect(page.getByRole('banner')).toBeVisible()
  await expect(page.getByRole('navigation').first()).toBeVisible()
  await expect(page.getByRole('contentinfo')).toBeVisible()
  expect(errors).toEqual([])
})

test('outlines: the level picker renders and opens a level', async ({ page }) => {
  await page.goto('/outlines')
  const firstLevel = page.getByRole('button', { name: /\d+ Level/ }).first()
  await expect(firstLevel).toBeVisible()
  await firstLevel.click()
  await expect(page).toHaveURL(/\/outlines\/\d+/)
})

test('cgpa: a signed-out visitor is sent to sign in', async ({ page }) => {
  // The calculator saves to the student's account, so a hermetic run can only prove the gate: no session, no grades.
  await page.goto('/cgpa')
  await expect(page.getByRole('heading', { name: 'Sign in to track your CGPA' })).toBeVisible()
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/login/)
})

test('quiz: the join form takes a code and shows the server refusal', async ({ page }) => {
  await page.goto('/play')
  await expect(page.getByRole('heading', { name: 'Join a game' })).toBeVisible()
  const join = page.getByRole('button', { name: /Join game/ })
  await expect(join).toBeDisabled()
  await page.getByLabel('Game code').fill('123456')
  await page.getByPlaceholder('e.g. Euler_Fan').fill('Smoke')
  await expect(join).toBeEnabled()
  await join.click()
  await expect(page.getByRole('alert')).toBeVisible()
})

test('admin: the dashboard redirects to login when signed out', async ({ page }) => {
  await page.goto('/admin')
  await expect(page).toHaveURL(/\/login/)
})
