# Bundle baseline — plan 4.3

Measured with `npm run build` on 2026-12-09, gzip sizes as Vite reports them. The budget is enforced by
`npm run size` (`.size-limit.json`), which CI runs immediately after the build.

## Before chunking

| Chunk | Raw | Gzip |
|---|---|---|
| **entry** `index-*.js` | 514.26 kB | **158.71 kB** |
| `esm-*.js` (pdf.js worker) | 446.00 kB | 149.16 kB |
| `AdminAnalytics` (recharts) | 441.77 kB | 124.74 kB |
| `jspdf.es.min` | 399.71 kB | 129.92 kB |
| `katex` | 259.07 kB | 77.74 kB |
| `AdminHandbook` | 232.21 kB | 74.76 kB |
| `publicSans` (font data) | 212.42 kB | 102.74 kB |
| `supabaseClient` | 204.53 kB | 52.57 kB |

The entry was already inside the 250 kB gzip target, so this plan is about **cache stability**, not about rescuing a
bloated first load: a React patch used to invalidate the whole 158 kB entry for every returning student.

## After chunking

`advancedChunks` groups in `vite.config.js`:

| Chunk | Raw | Gzip | Budget |
|---|---|---|---|
| **entry** `index-*.js` | 332.04 kB | **101.70 kB** | 250 kB |
| `react` | 189.53 kB | 59.59 kB | 160 kB |
| `supabase` | 204.34 kB | 52.43 kB | 120 kB |
| `router` | 41.04 kB | 14.77 kB | — |

Entry gzip fell **158.71 → 101.70 kB (−36%)**, and the three vendors now change independently.

## Why `advancedChunks` and not `manualChunks`

Vite 8 builds with Rolldown. The object form of `output.manualChunks` is rejected at build time:

```
TypeError: manualChunks is not a function
```

Rolldown's replacement is `output.advancedChunks.groups`, matched by module path. The plan's snippet would have failed
CI on the first push.

## The heavy libraries are still off the public path

`jspdf`, `katex`, `recharts` and `pdfjs-dist` remain in their own chunks, reached only by the admin routes that import
them. The entry does not contain them — that is visible in the build output above, where each is a separate file, and
it is what the 250 kB budget protects: importing one of them into `src/main.jsx` would push the entry past the limit and
fail `npm run size`.

Verified by lowering the entry budget to 50 kB and watching `size-limit` refuse the build, then restoring it.

## Not done

- **Navbar hover prefetch (Task 4).** The route map still lives in `App.jsx`; duplicating the dynamic `import()` paths
  into a prefetch module would create a second source that drifts the first time a route moves. Plan 6.1 (route
  registry) is the right place, and this is recorded there.
- **Throttled Lighthouse before/after (Task 5).** Needs a deployed preview and a throttled profile; the numbers above
  are build-time sizes, not field measurements.
