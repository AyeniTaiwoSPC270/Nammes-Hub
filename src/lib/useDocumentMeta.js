import { useEffect } from 'react'
import { ogCardPath, ogPage } from '../../api/_lib/ogPages.js'

// Per-page meta, set at runtime because this is a single-page app: the router decides what the page is after the shell
// has already served one `<title>` from index.html. That fallback stays — a crawler that does not run JavaScript, and a
// reader on a slow connection, both see it first.
export const SITE = 'https://www.nammeshub.com.ng'
const SUFFIX = ' · NAMMES Hub'

// An og:image has to be absolute. Every scraper that matters drops a relative one, and a dropped image is a link
// that previews as a line of text — which is what the whole site did while index.html shipped `/logo.png`.
function absolute(url) {
  return url && url.startsWith('/') ? `${SITE}${url}` : url
}

function setMeta(attribute, key, content) {
  if (!content) return
  let tag = document.head.querySelector(`meta[${attribute}="${key}"]`)
  if (!tag) {
    tag = document.createElement('meta')
    tag.setAttribute(attribute, key)
    document.head.appendChild(tag)
  }
  tag.setAttribute('content', content)
}

function setCanonical(href) {
  let link = document.head.querySelector('link[rel="canonical"]')
  if (!link) {
    link = document.createElement('link')
    link.setAttribute('rel', 'canonical')
    document.head.appendChild(link)
  }
  link.setAttribute('href', href)
}

/** A summary never carries markup or a newline into a meta tag. */
export function metaDescription(text, limit = 160) {
  if (!text) return ''
  const flat = String(text).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
  return flat.length > limit ? `${flat.slice(0, limit - 1).trimEnd()}…` : flat
}

/**
 * `page` names a row in `api/_lib/ogPages.js` and fills in the title, description, path and card, so a top-level
 * route states its slug once instead of restating four strings that the card was already drawn from. Explicit
 * `title`/`description`/`path`/`image` still win, which is what a detail page needs: its subject is a row, not a route.
 *
 * `og:image:width`/`height` are only claimed for a generated card. A news photo or a flyer has a shape of its own,
 * and telling a scraper 1200x630 about it would crop the picture in the preview.
 */
export function useDocumentMeta({ page, title, description, path, image, type = 'website' } = {}) {
  useEffect(() => {
    const preset = page ? ogPage(page) : null
    const finalTitle = title ?? preset?.title ?? null
    const finalDescription = description ?? preset?.description ?? null
    // A page that names no path still owns the address bar: without this the canonical link and og:url left behind
    // by the previous route survive a jump back to Home, and Google is told the home page is /about.
    const finalPath = path ?? preset?.path ?? (typeof window === 'undefined' ? null : window.location.pathname)
    const card = image ?? (preset ? ogCardPath(preset.slug) : null)

    // Home's title is the site's own name, and "NAMMES Hub · NAMMES Hub" is not a title.
    const fullTitle = finalTitle ? (finalTitle.includes('NAMMES Hub') ? finalTitle : `${finalTitle}${SUFFIX}`) : null
    if (fullTitle) document.title = fullTitle
    setMeta('name', 'description', metaDescription(finalDescription))
    setMeta('property', 'og:title', fullTitle)
    setMeta('property', 'og:description', metaDescription(finalDescription))
    setMeta('property', 'og:type', type)
    setMeta('property', 'og:url', finalPath ? `${SITE}${finalPath}` : null)
    setMeta('property', 'og:image', absolute(card))
    setMeta('property', 'og:image:width', preset && !image ? '1200' : null)
    setMeta('property', 'og:image:height', preset && !image ? '630' : null)
    setMeta('name', 'twitter:title', fullTitle)
    setMeta('name', 'twitter:description', metaDescription(finalDescription))
    setMeta('name', 'twitter:image', absolute(card))
    if (finalPath) setCanonical(`${SITE}${finalPath}`)
  }, [page, title, description, path, image, type])
}
