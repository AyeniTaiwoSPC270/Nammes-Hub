import { describe, expect, it } from 'vitest'
import { metaDescription } from './useDocumentMeta.js'
import { jsonLdString } from './jsonLd.js'

describe('metaDescription', () => {
  it('strips article markup, because a meta tag shows the tags as text', () => {
    expect(metaDescription('<p>Hello <strong>world</strong></p>')).toBe('Hello world')
  })

  it('collapses newlines and runs of spaces', () => {
    expect(metaDescription('one\n\ntwo    three')).toBe('one two three')
  })

  it('cuts at the limit with an ellipsis rather than a truncated word', () => {
    const result = metaDescription('a'.repeat(300))

    expect(result).toHaveLength(160)
    expect(result.endsWith('…')).toBe(true)
  })

  it('is empty for nothing, so the caller can skip writing the tag', () => {
    expect(metaDescription(undefined)).toBe('')
  })
})

describe('jsonLdString', () => {
  it('escapes a closing script tag, which would otherwise end the element early', () => {
    expect(jsonLdString({ headline: '</script><img src=x>' })).not.toContain('</script>')
  })

  it('stays valid json for a plain payload', () => {
    const payload = { '@type': 'NewsArticle', headline: 'Ada & Obi' }

    expect(JSON.parse(jsonLdString(payload))).toEqual(payload)
  })
})
