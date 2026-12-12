import { readFileSync } from 'node:fs'
import path from 'node:path'
import { OG_CARD_HEIGHT, OG_CARD_WIDTH, ogCardPath, ogPage, ogPageTitle } from '../ogPages.js'
import { isShareBot } from '../shareBots.js'
import { renderPage, siteOrigin } from './og.js'

// The tags for a top-level route, for a crawler that will not run the app.
//
// `useDocumentMeta` sets the right card on every one of these routes, in the browser. WhatsApp, Facebook, X,
// Telegram and Slack do not run it: they fetch the URL, read the HTML that comes back and stop. Every route is
// a static file here, so what came back was the shell -- one set of tags, the home page's -- and `/outlines`
// pasted into a group chat previewed as the front page.
//
// `vercel.json` therefore sends a *crawler's* request for these paths here and leaves everyone else on the
// static shell. That asymmetry is the whole design: rewriting every request would put a serverless hop and its
// cold start in front of `/outlines`, one of the busiest pages on the site, to serve the same HTML a file read
// already serves. `api/_lib/shareBots.js` is the list both halves read.
//
// Registered as `page-preview` on api/system.js rather than given its own entry point: the Hobby plan's twelve
// function slots are all taken.

/** The built SPA shell. null means the deploy is missing it, which is a build fault. */
export function readShell() {
  try {
    return readFileSync(path.join(process.cwd(), 'dist', 'index.html'), 'utf8')
  } catch {
    return null
  }
}

export function createPagePreviewHandler({ shell = readShell } = {}) {
  return async function handler(req, res) {
    const slug = typeof req.query?.page === 'string' ? req.query.page : ''
    const page = ogPage(slug)

    // The shell for everyone who is not a preview fetcher. The rewrite destination is a public URL -- somebody
    // can paste it, and a proxy can carry a User-Agent the rewrite matched -- and an unknown slug is not this
    // handler's business: those routes served the shell before it existed and still do.
    //
    // `isShareBot` rather than `!looksLikeBrowser`, because LinkedInBot sends `Mozilla` and the browser check in
    // og.js reads that as a person. A redirect there would be followed by nobody.
    if (!page || !isShareBot(req.headers)) {
      const html = shell()
      if (!html) {
        console.error('page-preview: dist/index.html is missing from the function bundle')
        res.setHeader('Content-Type', 'text/plain; charset=utf-8')
        res.status(500).send('Service unavailable')
        return
      }
      // Revalidate rather than cache: index.html carries hashed asset URLs, and a stale copy would point a
      // visitor at files the current deployment has already deleted.
      res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate')
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      res.status(200).send(html)
      return
    }

    // Absolute, and a file that exists for every slug in the registry -- `ogPages.test.js` fails if a card is
    // missing. The card is 1200x630 by construction, which is why the dimensions are claimed here and are not
    // on a news photo or a flyer.
    const image = `https://${siteOrigin()}${ogCardPath(page.slug)}`
    res.setHeader('Cache-Control', 'public, max-age=300')
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.status(200).send(
      renderPage({
        title: ogPageTitle(page),
        description: page.description,
        path: page.path,
        image,
        imageWidth: OG_CARD_WIDTH,
        imageHeight: OG_CARD_HEIGHT,
      }),
    )
  }
}

export default createPagePreviewHandler()
