import { createServer } from 'node:http'
import { describe, expect, it } from 'vitest'
import { inlineCss } from './inlineCss.js'

describe('inlineCss', () => {
  it('moves rules onto elements and keeps what only a style tag can hold', () => {
    const html = inlineCss(
      '<style>p{color:red}a:hover{color:green}@media (max-width:600px){p{color:blue!important}}td{width:50px}</style><p class="x">hi <a href="https://example.com">a</a></p><table><tr><td>y</td></tr></table>',
    )
    expect(html).toMatch(/<p class="x" style="color: ?red;?">/)
    expect(html).toContain('a:hover')
    expect(html).toContain('@media')
    expect(html).toMatch(/<td[^>]*width="50"/)
  })

  it('takes broken admin-written markup without throwing', () => {
    for (const html of ['<style>p{color:red</style><p>x</p>', '<style>}}} @@ nonsense {</style><div><p>x', '<p style="color:;;">x</p>', '']) {
      expect(() => inlineCss(html)).not.toThrow()
    }
  })

  it('never fetches a stylesheet the HTML points at', async () => {
    const hits = []
    const server = createServer((req, res) => {
      hits.push(req.url)
      res.end('p{color:red}')
    })
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    const base = `http://127.0.0.1:${server.address().port}`
    try {
      inlineCss(`<link rel="stylesheet" href="${base}/link.css"><style>@import url("${base}/import.css");</style><p>x</p>`)
    } finally {
      server.close()
    }
    expect(hits).toEqual([])
  })
})
