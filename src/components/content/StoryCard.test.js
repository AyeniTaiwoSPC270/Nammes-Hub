import { describe, it, expect } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { StoryCard } from './ContentCards.jsx'
import { defaultTheme } from '../../../api/_lib/contentTheme.js'

const render = (theme) =>
  renderToStaticMarkup(
    createElement(
      MemoryRouter,
      null,
      createElement(StoryCard, { to: '/x', theme, image: 'https://example.test/p.jpg', title: 'A' }),
    ),
  )

const withPicture = (page, image) => {
  const theme = defaultTheme(page)
  return { ...theme, card: { ...theme.card, image } }
}

describe('StoryCard picture', () => {
  it('fills the frame on a spotlight, keeping the top of the photo', () => {
    for (const mode of ['cover', 'plain']) {
      const html = render(withPicture('spotlight', mode))
      expect(html, mode).toContain('object-cover object-top')
      expect(html, mode).not.toContain('blur-xl')
    }
  })

  it('still shows the whole picture on a blog card', () => {
    expect(render(withPicture('blog', 'cover'))).toContain('blur-xl')
  })

  it('draws no picture when the look says none', () => {
    expect(render(withPicture('spotlight', 'none'))).not.toContain('<img')
  })
})
