import { defineConfig, devices } from '@playwright/test'

// The smoke suite runs against `vite preview`: the real build artifact, not the dev server, so a chunk that 404s
// behind lazyRetry fails here. The env keys are the same placeholders CI's build step uses, so nothing in these tests
// can reach a live Supabase project. Port 4173 is Vite's preview default, kept clear of the 5199/5201 dev ports.
const PORT = 4173

export default defineConfig({
  testDir: './e2e',
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1280, height: 800 },
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } }],
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    // A cold build is about two minutes on a slow machine.
    timeout: 300_000,
    env: {
      VITE_SUPABASE_URL: 'https://example.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'ci-placeholder',
    },
  },
})
