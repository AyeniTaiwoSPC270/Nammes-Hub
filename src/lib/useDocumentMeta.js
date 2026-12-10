import { useEffect } from 'react'

// Per-page meta, set at runtime because this is a single-page app: the router decides what the page is after the shell
// has already served one `<title>` from index.html. That fallback stays — a crawler that does not run JavaScript, and a
// reader on a slow connection, both see it first.
export const SITE = 'https://www.nammeshub.com.ng'
const SUFFIX = ' · NAMMES Hub'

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

export function useDocumentMeta({ title, description, path, image }) {
  useEffect(() => {
    if (title) document.title = `${title}${SUFFIX}`
    setMeta('name', 'description', metaDescription(description))
    setMeta('property', 'og:title', title ? `${title}${SUFFIX}` : null)
    setMeta('property', 'og:description', metaDescription(description))
    setMeta('property', 'og:type', 'article')
    setMeta('property', 'og:url', path ? `${SITE}${path}` : null)
    setMeta('property', 'og:image', image)
    if (path) setCanonical(`${SITE}${path}`)
  }, [title, description, path, image])
}
