import { getSupabaseAdmin } from '../supabaseAdmin.js'
import { enqueueEmails } from '../emailQueue.js'
import { loadEmailDesign, renderNewContentEmail, SITE_URL } from '../emailTemplates.js'
import { isSafeRecordKey, isWebhookAuthentic } from '../webhookAuth.js'
import { logError } from '../logError.js'
import { richTextPlain } from '../../../src/lib/richText.js'

const ROUTE = 'story-notify'

const TABLES = {
  spotlights: {
    path: 'spotlight',
    flag: 'spotlight',
    channel: 'spotlight',
    emailFlag: 'email_spotlights',
    columns: 'id, slug, name, headline, photo_url, status, email_followers',
    content: (row) => ({ eyebrow: 'Spotlight', title: row.name, image: row.photo_url, summary: row.headline, subject: `Spotlight: ${row.name}` }),
  },
  blog_posts: {
    path: 'blog',
    flag: 'blog',
    channel: 'blog',
    emailFlag: 'email_blog_posts',
    columns: 'id, slug, title, summary, body, cover_url, status, email_followers',
    content: (row) => ({
      eyebrow: 'Blog',
      title: row.title,
      image: row.cover_url,
      summary: row.summary || richTextPlain(row.body).slice(0, 200),
      subject: `New on the blog: ${row.title}`,
    }),
  },
}

// The picture goes into an HTML attribute, so only a plain https URL with nothing to break out of it.
const safeImage = (url) => (/^https:\/\/[^\s"'<>]+$/.test(url ?? '') ? url : undefined)

/**
 * Called by the database when a spotlight or post becomes published. The row is re-read here, so the request
 * can say which story but never what the email says, and the dedupe key makes a second call harmless.
 */
export function createStoryNotifyHandler({ getClient = getSupabaseAdmin, enqueue = enqueueEmails } = {}) {
  return async function handler(req, res) {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed' })
      return
    }
    const { table, id } = req.body ?? {}
    const meta = Object.hasOwn(TABLES, table) ? TABLES[table] : null
    if (!meta || !isSafeRecordKey(id)) {
      res.status(400).json({ error: 'Unsupported table or invalid id' })
      return
    }
    const client = getClient()
    if (!(await isWebhookAuthentic(client, { headers: req.headers, table, key: id }))) {
      res.status(401).json({ error: 'Unauthorized' })
      return
    }

    const { data: flag } = await client.from('feature_flags').select('enabled').eq('key', meta.flag).maybeSingle()
    // The owner's email pause. As in the database trigger, a missing row reads as on.
    const { data: emailFlag } = await client.from('feature_flags').select('enabled').eq('key', meta.emailFlag).maybeSingle()
    const { data: row } = await client.from(table).select(meta.columns).eq('id', id).maybeSingle()
    if (flag?.enabled !== true || emailFlag?.enabled === false || !row || row.status !== 'published' || !row.email_followers) {
      res.status(200).json({ queued: 0 })
      return
    }

    const { data: followers, error } = await client.rpc('story_follower_emails', { p_channel: meta.channel })
    if (error) {
      console.error(`${ROUTE}: could not load followers`, error)
      await logError(client, ROUTE, error, 500)
      res.status(500).json({ error: 'Could not load followers' })
      return
    }

    const content = meta.content(row)
    const html = renderNewContentEmail(
      {
        eyebrow: content.eyebrow,
        title: content.title,
        url: `${SITE_URL}/${meta.path}/${row.slug}`,
        imageUrl: safeImage(content.image),
        details: content.summary ? [{ label: 'About', value: content.summary }] : [],
        buttonText: 'Read it →',
      },
      await loadEmailDesign(client, 'new_content'),
    )
    const withUnsubscribe = (token) => {
      const line = `<p style="text-align:center;font-size:12px;color:#6b7280">You follow this by email. <a href="${SITE_URL}/spotlight/unsubscribe?token=${token}">Unsubscribe</a></p>`
      return html.includes('</body>') ? html.replace('</body>', `${line}</body>`) : `${html}${line}`
    }

    const { queued, error: queueError } = await enqueue(
      client,
      followers.map((follower) => ({
        kind: 'story',
        to: follower.email,
        subject: content.subject,
        html: withUnsubscribe(follower.token),
        dedupeKey: `story:${table}:${id}:${follower.email}`,
      })),
    )
    if (queueError) {
      console.error(`${ROUTE}: could not queue emails`, queueError)
      await logError(client, ROUTE, queueError, 500)
      res.status(500).json({ error: 'Could not queue the emails' })
      return
    }
    res.status(200).json({ queued })
  }
}

export default createStoryNotifyHandler()
