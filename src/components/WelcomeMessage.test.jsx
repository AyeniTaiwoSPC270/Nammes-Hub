import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import WelcomeMessage from './WelcomeMessage'

describe('WelcomeMessage', () => {
  it('shows skeleton bars, and none of the copy, while the site content is loading', () => {
    const html = renderToStaticMarkup(<WelcomeMessage loading />)

    expect(html).toContain('role="status"')
    expect(html).toContain('animate-pulse')
    // The heading is fixed copy, so it stays; the admin-edited parts are what the bars stand in for.
    expect(html).toContain('A Message from the President')
  })

  it('shows the message, name and role once the content is in', () => {
    const html = renderToStaticMarkup(
      <WelcomeMessage name="Ada Obi" role="President" message={'First paragraph.\n\nSecond paragraph.'} photoUrl="/p.jpg" />,
    )

    expect(html).toContain('First paragraph.')
    expect(html).toContain('Second paragraph.')
    expect(html).toContain('Ada Obi')
    expect(html).toContain('President')
    expect(html).toContain('/p.jpg')
    expect(html).not.toContain('animate-pulse')
    expect(html).not.toContain('role="status"')
  })
})
