# Rate-limit burst drill

The limiter has unit tests. This drill is the other half: it proves the deployed path — Vercel, Upstash and the
endpoint that calls them — actually refuses a burst, and that the refusal tells the caller when to come back.

**Run it against staging only.** The counters key on the caller's address, so a drill against production would
throttle a real campus network for a minute. The script refuses a `nammeshub.com.ng` URL that is not a staging host.

## Run it

```bash
node scripts/rate-limit-drill.mjs --url https://<staging-host>/api/submit-public --count 45
# or: npm run rate-limit:drill -- --url https://<staging-host>/api/submit-public
```

| Flag | Default | Meaning |
|---|---|---|
| `--url` | required | The endpoint to burst. `submit-public` is the intended target. |
| `--count` | `limit + 12` | How many requests to send. A count at or below the limit cannot pass. |
| `--concurrency` | `8` | Requests in flight at once. Above 1 is what makes a distributed burst rather than a queue. |
| `--limit` | `30` | The bucket's limit, used to size the default count. |
| `--window` | `60` | Only used in the "wait this long to retry" message. |

## What a pass means

All four must hold, and the script exits non-zero when any does not:

1. **At least one 429.** No refusal means the limiter is not counting — a missing `UPSTASH_*` value, a route that
   bypasses `limitRequest`, or a rate that never reached the limit.
2. **Every 429 carries `Retry-After`.** A 429 with no reset time is half a limit: the client retries immediately and
   re-triggers it.
3. **No 2xx.** A successful request means the drill wrote a real row (it sends an incomplete `contact` body so it
   should not), or `--url` points at a route with no limiter.
4. **No 5xx.** A 503 on `submit-public` usually means the `public_forms` flag is paused, which is a reason to check the
   flag before blaming the limiter.

The expected shape is: N × `400` (counted, then failed validation), then `429` for the rest.

## After it runs

- **Your own address is now limited for a minute.** That includes the browser you are testing with. Wait out the
  window or expect 429s from a manual attempt.
- **Record the run** in the programme status block of
  `docs/superpowers/plans/2026-11-09-program-build-order.md`, with the staging host and the date — that entry is the
  Phase 3 gate this drill exists to clear.

## Known limits

- The drill cannot verify the Upstash dashboard's command count; check it afterwards if the pass is inexplicably quick
  (a fail-open limiter with no keys answers 200s, and problem 3 catches that).
- A drill run from two networks at once tests two counters, not one. Run it from one place.
