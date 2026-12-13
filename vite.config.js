import { defineConfig, configDefaults } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { visualizer } from 'rollup-plugin-visualizer'

// `ANALYZE=1 npm run build` writes dist/stats.html. It is a build-time flag rather than a second config file so the
// numbers in docs/perf/bundle-baseline-2026-12.md always come from the same pipeline that ships.
const analyze = process.env.ANALYZE ? [visualizer({ filename: 'dist/stats.html', open: false, gzipSize: true })] : []

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // The app shell, for when a student opens the Hub with no signal. `prompt` rather than `autoUpdate`: a page with a
    // live quiz in it must never reload itself, so the update is offered and the student decides. Registration lives in
    // src/components/ServiceWorkerUpdater.jsx because the prompt is a toast.
    VitePWA({
      registerType: 'prompt',
      // The component calls registerSW itself, so the plugin should not inject a second registration.
      injectRegister: false,
      includeAssets: ['favicon.svg', 'logo-small.png'],
      // public/manifest.webmanifest is already linked from index.html; the plugin should not overwrite it.
      manifest: false,
      workbox: {
        // The app shell answers every navigation: the routes are client-side, so an offline reload has to load
        // index.html and let the router decide. /offline itself renders when a lazy chunk fails, and its own JS is
        // precached with everything else.
        navigateFallback: 'index.html',
        // A cached API answer is worse than an error: stale quiz state, stale balances, stale everything.
        navigateFallbackDenylist: [/^\/api\//],
        // The shell only: index.html, the CSS, the icons and the four chunks the entry boot needs. Every
        // route chunk (AdminAnalytics alone is 432 KB) is fetched on demand and cached by the runtime rule
        // below, so a student on a data plan does not download the admin dashboard to read an outline.
        // Budget: well under the 2 MB this plan sets, measured at build time below.
        globPatterns: [
          '**/*.{html,css,svg,png,woff2}',
          'theme-init.js',
          'assets/index-*.js',
          'assets/react-*.js',
          'assets/router-*.js',
          'assets/supabase-*.js',
        ],
        // The 9.9 MB handbook PDF stays on the network (and the local, git-ignored node_modules tree is not part of
        // the app at all); precaching either would blow the 2 MB budget this plan sets.
        //
        // `og/**` are the 1200x630 share cards. They match the png glob above by accident, and precaching them would
        // push ~0.9 MB into every student's install so a service worker could hold pictures only a crawler ever
        // fetches -- the cards are read by WhatsApp and Facebook, not by the app.
        globIgnores: ['documents/**', 'og/**', '**/node_modules/**'],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        runtimeCaching: [
          {
            // A page the student has already opened works offline: its chunk is in this cache from that
            // visit. StaleWhileRevalidate, not CacheFirst, so a redeploy is picked up on the next load.
            urlPattern: /\/assets\/.*\.(?:js|css|woff2)$/,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'app-assets', expiration: { maxEntries: 80, maxAgeSeconds: 2592000 } },
          },
          {
            // The icon-font stylesheet and the files it points at. Google's own URLs, so a cache name of our own.
            // Anchored on the trailing slash, not just the hostname: an unanchored host pattern matches
            // fonts.googleapis.com.example.net too, which is the whole point of not trusting one.
            urlPattern: /^https:\/\/fonts\.googleapis\.com\//,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'gfonts-css', expiration: { maxEntries: 8, maxAgeSeconds: 2592000 } },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\//,
            handler: 'CacheFirst',
            options: { cacheName: 'gfonts-files', expiration: { maxEntries: 16, maxAgeSeconds: 31536000 } },
          },
        ],
      },
      devOptions: { enabled: false },
    }),
    ...analyze,
  ],
  build: {
    rollupOptions: {
      output: {
        // Three vendors that change on their own schedule: a React patch should not invalidate the Supabase chunk in
        // every student's cache. Everything else keeps Vite's own splitting, which already isolates the heavy admin
        // libraries (jspdf, katex, recharts) into the routes that import them.
        //
        // `advancedChunks`, not `manualChunks`: Vite 8 builds with Rolldown, where the object form of manualChunks is
        // rejected outright (`manualChunks is not a function`).
        advancedChunks: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            { name: 'router', test: /node_modules[\\/]react-router/ },
            { name: 'supabase', test: /node_modules[\\/]@supabase[\\/]/ },
          ],
        },
      },
    },
  },
  test: {
    // `.claude/worktrees/*` are full checkouts of this repo. A stale one contributes its own tests, which resolve
    // paths against this tree and fail on migrations that only exist on one side -- see the design note in
    // docs/superpowers/specs/2026-10-17-test-isolation-design.md.
    // `e2e/` is Playwright's: its `*.spec.js` files match vitest's default include and would fail to import.
    exclude: [...configDefaults.exclude, '**/.claude/**', 'e2e/**'],
  },
})
