import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { WishlistPage } from '../pages/WishlistPage'
import { StoreProvider, useStore } from '../store'

function CatalogFilterControl() {
  const { refreshCatalog, products } = useStore()
  return <div>
    <button onClick={() => void refreshCatalog('?q=unmatched')}>Apply catalog filter</button>
    <span>Catalog matches: {products.length}</span>
  </div>
}

function DemoWishlistControl() {
  const { enterDemo, toggleWishlist } = useStore()
  return <div>
    <button onClick={() => enterDemo('customer')}>Enter customer demo</button>
    <button onClick={() => void toggleWishlist('p1')}>Save demo product</button>
  </div>
}

describe('wishlist rendering', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('keeps persisted wishlist rows visible when the catalog is filtered', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const path = String(input)
      if (path.endsWith('/auth/me')) return json({ id: 'customer-1', name: 'Customer', email: 'c@example.com', phone: '5550100', role: 'customer' })
      if (path.endsWith('/cart')) return json({ items: [], total: '0.00' })
      if (path.endsWith('/wishlist')) return json([{ productId: 'saved-1', name: 'Persisted saved item', categoryId: 'category-1', price: '24.50' }])
      if (path.endsWith('/categories')) return json([])
      if (path.includes('/products')) return json([])
      return json({})
    })
    vi.stubGlobal('fetch', fetchMock)
    render(<StoreProvider><MemoryRouter><WishlistPage/><CatalogFilterControl/></MemoryRouter></StoreProvider>)

    expect(await screen.findByText('Persisted saved item')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Apply catalog filter' }))
    await waitFor(() => expect(screen.getByText('Catalog matches: 0')).toBeInTheDocument())
    expect(screen.getByText('Persisted saved item')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/wishlist', expect.any(Object))
  })

  it('stores and renders saved demo products without API persistence', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 401 })))
    render(<StoreProvider><MemoryRouter><WishlistPage/><DemoWishlistControl/></MemoryRouter></StoreProvider>)
    fireEvent.click(screen.getByRole('button', { name: 'Enter customer demo' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save demo product' }))
    expect(await screen.findByText('Cloud Knit Sneakers')).toBeInTheDocument()
    expect(fetch).toHaveBeenCalledTimes(1)
  })
})

function json(data: unknown) {
  return new Response(JSON.stringify({ data }), { status: 200, headers: { 'Content-Type': 'application/json' } })
}
