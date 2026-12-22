import { formatScore } from '../hodPresets.js'
import { teamLabel } from '../hodStandings.js'
import { ogCardPath } from '../ogPages.js'
import { getSupabaseAdmin } from '../supabaseAdmin.js'

// A stage's public name. `src/lib/hodView.js` has the same map for the pages, but that module is browser-side;
// this one is four entries and a preview is the only consumer here.
const HOD_STAGES = { group: 'Group', quarter: 'Quarter-final', semi: 'Semi-final', final: 'Final', third: 'Third-place match' }

// Server-rendered Open Graph tags, so a quiz link pasted into a WhatsApp group previews as itself instead of as a bare
// "Nammes Hub". WhatsApp does not run JavaScript, so the only thing it can read is what this function returns.
//
// Two decisions are worth stating, because both look like omissions:
//
//   * The join preview is deliberately generic. A join code only has to be unique while its game is running, and
//     resolving it here would turn the code into a public lookup endpoint. A preview is generated from a URL that is
//     by definition already in someone's hand, so there is nothing to protect. The invite is the code; the preview
//     only says that a quiz exists.
//   * This is registered on api/system.js rather than given its own entry point, which costs one serverless function
//     slot out of twelve used. See the note in api/system.js.
//
// No auth, and nothing here reads a secret: every value rendered is either a constant or public text, escaped.

const SITE = 'NAMMES HUB'

// A quiz title is admin-authored and lands inside <meta content="...">. Unescaped, this endpoint is a reflected XSS
// sink on a public URL. `'` becomes &#x27; because that is what React emits, so the two agree.
export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
}

// The fallback copy for each kind of link. `target` is where a person ends up: a crawler reads the tags below, and
// anyone opening the link in a browser is redirected to this path instead.
export const PREVIEWS = {
  join: {
    card: 'quiz',
    title: 'A live quiz is waiting',
    description: 'Join on your phone and answer along with everyone else. Tap the link to get in.',
    target: (q) => `/play?code=${encodeURIComponent(q.code ?? '')}`,
  },
  battle: {
    card: 'quiz',
    title: 'A quiz battle is waiting',
    description: 'Someone is waiting to play you. Answer fast, answer right, and take the round.',
    target: (q) => `/battle?code=${encodeURIComponent(q.code ?? '')}`,
  },
  result: {
    card: 'quiz',
    title: 'Quiz results',
    description: 'The final leaderboard for this quiz. Open the link to see the board.',
    target: (q) => (UUID.test(String(q.session ?? '')) ? `/host/${q.session}` : '/'),
  },
  // An HOD result is shared into a WhatsApp group, the same audience as a quiz. The match was already
  // published on the public page, so naming the levels and the score discloses nothing new.
  'hod-match': {
    card: 'hod-games',
    title: 'An HOD Games result',
    description: 'Open the link for the score, the lineups and the player of the match vote.',
    target: (q) => (UUID.test(String(q.match ?? '')) ? `/hod-games/match/${q.match}` : '/hod-games'),
  },
}

export function siteOrigin() {
  return process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL || 'nammes-hub.vercel.app'
}

export function renderPage({ title, description, path = '/', image, imageWidth, imageHeight }) {
  const origin = `https://${siteOrigin()}`
  const url = `${origin}${path}`
  // The article card passes its own generated image; a quiz preview falls back to the home card, which is 1200x630
  // and therefore fills the card the tags promise. It used to fall back to logo.png, a near-square crest.
  const imageHref = image ? String(image) : `${origin}/og/home.jpg`
  // Only the fallback card has known dimensions. A flyer or a photo has whatever shape it was uploaded at, and
  // telling a scraper 1200x630 about it would crop the picture in the preview.
  const width = image ? imageWidth : (imageWidth ?? 1200)
  const height = image ? imageHeight : (imageHeight ?? 630)
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}">
<link rel="canonical" href="${escapeHtml(url)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${escapeHtml(SITE)}">
<meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="${escapeHtml(description)}">
<meta property="og:image" content="${escapeHtml(imageHref)}">
${width && height ? `<meta property="og:image:width" content="${escapeHtml(width)}">\n<meta property="og:image:height" content="${escapeHtml(height)}">\n` : ''}
<meta property="og:url" content="${escapeHtml(url)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escapeHtml(title)}">
<meta name="twitter:description" content="${escapeHtml(description)}">
<meta name="twitter:image" content="${escapeHtml(imageHref)}">
</head>
<body><p><a href="${escapeHtml(url)}">${escapeHtml(title)}</a></p></body>
</html>`
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// WhatsApp and the other preview fetchers do not send a browser's User-Agent, and they do not follow a redirect when
// they want a preview. A link a person taps does the opposite. Telling the two apart by UA is the standard way to serve
// one URL as both a card and a landing page, and it fails safe: an unrecognised fetch gets the tags, which is the
// harmless answer.
export function looksLikeBrowser(headers = {}) {
  return /Mozilla/i.test(String(headers['user-agent'] ?? headers['User-Agent'] ?? ''))
}

export function createOgHandler(getClient) {
  return async function handler(req, res) {
    const query = req.query ?? {}
    const type = typeof query.type === 'string' ? query.type : ''
    const preview = PREVIEWS[type]

    // Not this endpoint's business. A 404 rather than the app shell keeps a mistyped or stale /api/og out of the
    // crawlers' cache, instead of handing every broken link the same card.
    //
    // The content type is a header because `res.type()` does not exist on Vercel's Node response -- it is an Express
    // method, it is undefined here, and calling it fails the invocation with FUNCTION_INVOCATION_FAILED.
    if (!preview) {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8')
      res.status(404).send('Not found')
      return
    }

    const session = typeof query.session === 'string' ? query.session : ''

    // A person tapping the link wants the quiz, not a page about it. No-store, because a redirect cached by a browser
    // would keep sending people to the next game's code.
    if (looksLikeBrowser(req.headers)) {
      res.setHeader('Cache-Control', 'no-store')
      res.redirect(302, preview.target(query))
      return
    }

    let copy = { title: preview.title, description: preview.description }

    if (type === 'result' && UUID.test(session)) {
      // A finished board is what the player has already chosen to share, so naming it discloses nothing new.
      const { data } = await getClient()
        .from('quiz_sessions')
        .select('state, quizzes(title)')
        .eq('id', session)
        .maybeSingle()
      const quizTitle = Array.isArray(data?.quizzes) ? data.quizzes[0]?.title : data?.quizzes?.title
      if (data?.state === 'finished' && quizTitle) copy = { ...copy, title: `${quizTitle} — final scores` }
    }

    if (type === 'hod-match') {
      const matchId = typeof query.match === 'string' ? query.match : ''
      if (UUID.test(matchId)) {
        const { data } = await getClient()
          .from('hod_matches')
          .select(
            'status, stage, home_score, away_score, sport:hod_sports(name), ' +
              'home:hod_teams!hod_matches_home_team_id_fkey(level, name), ' +
              'away:hod_teams!hod_matches_away_team_id_fkey(level, name)',
          )
          .eq('id', matchId)
          .maybeSingle()
        const one = (value) => (Array.isArray(value) ? value[0] : value)
        const sport = one(data?.sport)
        const home = one(data?.home)
        const away = one(data?.away)
        // A deleted or mistyped id keeps the generic card rather than "TBD v TBD".
        if (data && (home || away)) {
          // Only a finished match names a score. A live one would be cached for five minutes and read as final.
          const scored =
            data.status === 'final' && data.home_score != null && data.away_score != null
              ? `${teamLabel(home)} ${formatScore(data.home_score)}–${formatScore(data.away_score)} ${teamLabel(away)}`
              : `${teamLabel(home)} v ${teamLabel(away)}`
          copy = {
            title: [scored, sport?.name].filter(Boolean).join(' · '),
            description: [HOD_STAGES[data.stage], 'HOD Games'].filter(Boolean).join(' · '),
          }
        }
      }
    }

    // WhatsApp refetches aggressively. Without this, every preview cold-starts a serverless handler, which is how a
    // share feature becomes the reason a game feels slow.
    res.setHeader('Cache-Control', 'public, max-age=300')
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    const image = `https://${siteOrigin()}${ogCardPath(preview.card)}`
    res.status(200).send(renderPage({ ...copy, path: preview.target(query), image, imageWidth: 1200, imageHeight: 630 }))
  }
}

export default createOgHandler(getSupabaseAdmin)