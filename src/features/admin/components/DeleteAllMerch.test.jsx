import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ToastProvider } from '../../../lib/ToastContext'

// The server action is not what this test is about; the page-level check is that the control renders
// with the phrase it will demand, so nobody can arm it with a stray click.
vi.mock('../../../data/merch', () => ({
  invalidateMerch: () => {},
  purgeAllMerch: async () => ({}),
}))

const { default: DeleteAllMerch } = await import('./DeleteAllMerch')

function renderControl() {
  const queryClient = new QueryClient()
  return renderToStaticMarkup(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <DeleteAllMerch />
      </ToastProvider>
    </QueryClientProvider>,
  )
}

describe('DeleteAllMerch', () => {
  it('spells out what is deleted before offering the button', () => {
    const html = renderControl()

    expect(html).toContain('Danger zone')
    expect(html).toContain('every item, choice and order')
    expect(html).toContain('switches the')
    expect(html).toContain('This cannot be undone.')
    expect(html).toContain('Delete all merch…')
    // Closed until the admin arms it: the typed field is not on screen yet.
    expect(html).not.toContain('DELETE ALL MERCH to confirm')
  })
})
