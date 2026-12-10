# Web vitals and RUM — plan 4.5

## What reports

`src/lib/vitals.js`, imported dynamically from `src/main.jsx` **only when `import.meta.env.PROD`**:

| Metric | What it answers |
|---|---|
| LCP | When the biggest thing on the page actually appeared |
| INP | How long the page took to react to a tap |
| CLS | How much the layout moved while reading |
| TTFB | Whether the problem is the network or the code |

Each arrives as a Sentry event with `metric`, `rating` (`good` / `needs-improvement` / `poor`, as the library defines
them) and a **route template**, plus the value as a measurement.

## Two decisions worth knowing

- **The route, never the URL.** `src/lib/vitalsRoutes.js` replaces UUIDs, numeric ids, merch order codes and any query
  string before anything is sent, so `/merch/orders/NMH-A7K2` reports as `/merch/orders/:code`. An unfiltered pathname
  would put a student's share link or order code into an analytics tool.
- **An event with measurements, not a message.** `captureMessage` would put a "web-vital LCP" line in the issue stream
  as something that needs fixing; `captureEvent` with tags and measurements is what a metric alert can be built on.

## Bundle cost

`web-vitals` builds into its own 8.83 kB (3.33 kB gzip) chunk, fetched only after the app has rendered. The entry chunk
moved by 0.11 kB — the dynamic-import stub.

## Not verified, honestly

- **No event has been seen in Sentry.** That needs a production build with a real `VITE_SENTRY_DSN` and a browser;
  local dev is deliberately excluded, so the reporter is a no-op on the machine this was written on.
- **`tracesSampleRate` stays 0.** The plan wanted 0.1 with browser tracing. Turning on tracing puts a span payload on
  every sampled pageload and is a separate decision with a real cost; these vitals arrive without it.
- **The alert does not exist yet.** Sentry → Alerts → metric alert on `p75(web-vital LCP) > 3.0s over 10 min` is a
  dashboard step, and the metric name has to be confirmed against the first real events before the filter is written
  down. When it is, add the exact filter to this file and to `ADMIN.md`.
- **There is no baseline table yet.** It needs a week of production traffic, which is also when the p50/p75/p95 per
  route can be filled in here.
