import { createClient } from '@supabase/supabase-js'

// Uptime probe: confirms the API runs and the database answers. Uses the public key and returns no data.
//
// The body is deliberately tiny. UptimeRobot polls this every five minutes and a student can read it too, so it
// carries a commit sha (which deploy is live) and nothing about the schema. The latency is the duration of one
// head-only read, not a dependency breakdown — that stays on the admin System page.
export default async function handler(_req, res) {
  res.setHeader('Cache-Control', 'no-store')
  const started = Date.now()
  const version = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null
  try {
    const db = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
    const { error } = await db.from('site_content').select('id', { head: true, count: 'exact' }).limit(1)
    res.status(error ? 503 : 200).json({ ok: !error, version, latencyMs: Date.now() - started })
  } catch {
    res.status(503).json({ ok: false, version, latencyMs: Date.now() - started })
  }
}
