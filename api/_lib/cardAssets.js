import { readFileSync } from 'node:fs'
import path from 'node:path'

// The two pieces of I/O every share card needs before it can draw. Server-only: node:fs has no
// place in a browser bundle, and nothing in src/ may import this.
//
// They live here rather than in one of the card handlers because the news preview and the merch
// share both need "a photo with a hard timeout" and "the Hub mark", and the second copy of a
// timeout is how one card starts hanging on a slow CDN while the other does not.

/** The photo's bytes, or null for any failure at all. A card without a photo is a gradient, not an error. */
export async function fetchImageBytes(url, timeoutMs = 3000) {
  if (typeof url !== 'string' || !url.startsWith('https://')) return null
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) })
    if (!response.ok) return null
    return Buffer.from(await response.arrayBuffer())
  } catch {
    return null
  }
}

/** public/logo.png, or null when the deploy is missing it. */
export function readPublicLogo() {
  try {
    return readFileSync(path.join(process.cwd(), 'public', 'logo.png'))
  } catch {
    return null
  }
}
