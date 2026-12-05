import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { ToastProvider } from '../../lib/ToastContext'
import ShareMerchItem from './ShareMerchItem'

// The share sheet itself cannot be exercised without a browser; what this locks down is that the
// control is on the page for a live item and points the download at the generated card, not at the
// item photo.
describe('ShareMerchItem', () => {
  it('offers a share button and the card download for a live item', () => {
    const html = renderToStaticMarkup(
      <ToastProvider>
        <ShareMerchItem item={{ id: '8f14e45f-ceea-4a67-9b7f-2d3c1a0e5b11', name: 'NAMMES hoodie', price_ngn: 12000 }} />
      </ToastProvider>,
    )

    expect(html).toContain('Share this item')
    expect(html).toContain('/api/merch-share-card?id=8f14e45f-ceea-4a67-9b7f-2d3c1a0e5b11')
    expect(html).toContain('Download card')
    expect(html).toContain('download="nammes-hoodie.png"')
  })
})
