import { defineConfig, configDefaults } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { visualizer } from 'rollup-plugin-visualizer'

// `ANALYZE=1 npm run build` writes dist/stats.html. It is a build-time flag rather than a second config file so the
// numbers in docs/perf/bundle-baseline-2026-12.md always come from the same pipeline that ships.
const analyze = process.env.ANALYZE ? [visualizer({ filename: 'dist/stats.html', open: false, gzipSize: true })] : []

export default defineConfig({
  plugins: [react(), tailwindcss(), ...analyze],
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
    exclude: [...configDefaults.exclude, '**/.claude/**'],
  },
})
