// The link-preview fetchers, in one list, because two files have to agree about them: `vercel.json` sends a
// request here by matching its User-Agent, and the handler decides what to send back. A name in the rewrite and
// not here would be routed here and then handed the app shell like any browser; a name here and not in the
// rewrite would never arrive at all. `pagePreview.test.js` fails on either drift.
//
// Kept as the bare alternation so the JSON can hold `(?i).*(?:<this>).*` and this file can build the same regex,
// rather than one being a hand-copy of the other. The `.*` on both sides is not decoration: a `has` value is matched
// against the whole header, so `WhatsApp/2.26.5 A` only matches a pattern that allows a prefix and a suffix. The
// group is non-capturing because `$1` in that rewrite's destination has to stay the source path segment.
//
// Two agents are deliberately absent:
//   * Googlebot, and Bingbot with it. Both send `Mozilla/...` and both fetch the page as a browser would; the
//     browser hook sets their tags, and `looksLikeBrowser` in og.js would call them a browser anyway.
//   * Anything that renders JavaScript. This list is only for the fetchers that read the HTML and stop, which is
//     what makes a static shell with one set of tags useless to them.
//
// Pure and dependency-free, like the rest of api/_lib: `vercel.json` is the only other reader.
export const SHARE_BOT_SOURCE =
  'facebookexternalhit|meta-externalagent|whatsapp|twitterbot|slackbot|linkedinbot|telegrambot|discordbot|' +
  'skypeuripreview|pinterest|redditbot|vkshare|embedly|iframely|bitlybot|quora link preview'

/** The `has` value in `vercel.json`, built from the same list so the two cannot drift. */
export const SHARE_BOT_PATTERN = `(?i).*(?:${SHARE_BOT_SOURCE}).*`

const SHARE_BOT = new RegExp(`(?:${SHARE_BOT_SOURCE})`, 'i')

/** Is this request a link-preview fetcher? Case-insensitive, like the rewrite's `(?i)`. */
export function isShareBot(headers = {}) {
  const agent = headers['user-agent'] ?? headers['User-Agent'] ?? ''
  return SHARE_BOT.test(String(agent))
}
