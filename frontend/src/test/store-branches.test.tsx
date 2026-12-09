import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { StoreProvider, useStore } from '../store'

function StoreActions() {
  const store = useStore()
  const safely = (action: () => Promise<unknown>) => void action().catch(() => undefined)
  return <section>
    <output data-testid="state">{[
      store.user?.role || 'signed-out',
      store.demoMode,
      store.catalogOffline,
      store.cart.items.length,
      store.wishlist.length,
      store.products.length,
      store.orders.length,
      store.storeError,
    ].join('|')}</output>
    <button onClick={() => safely(() => store.login('qa@example.test', 'GoodPass1'))}>Login</button>
    <button onClick={() => safely(() => store.setCart('product-1', 2))}>Set cart</button>
    <button onClick={() => safely(() => store.removeCart('product-1'))}>Remove cart</button>
    <button onClick={() => safely(() => store.toggleWishlist('product-1'))}>Toggle wishlist</button>
    <button onClick={() => safely(() => store.refreshCatalog('?q=lamp'))}>Refresh catalog</button>
    <button onClick={() => safely(() => store.refreshOrders())}>Refresh orders</button>
    <button onClick={() => safely(() => store.createOrder({ name: 'QA', phone: '5550100', state: 'CA', postalCode: '90210' }))}>Create order</button>
    <button onClick={() => safely(() => store.logout())}>Logout</button>
    <button onClick={() => store.enterDemo('customer')}>Enter customer demo</button>
    <button onClick={() => store.enterDemo('admin')}>Enter admin demo</button>
    <button onClick={() => safely(() => store.setCart('p1', 2))}>Set demo cart</button>
  </section>
}

describe('store operation branches', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('hydrates a session and exercises persisted cart, wishlist, catalog, orders, and logout', async () => {
    const customer = { id: 'customer-1', name: 'QA', email: 'qa@example.test', phone: '5550100', role: 'customer' }
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input)
      const method = init?.method || 'GET'
      if (path.endsWith('/auth/me')) return new Response('', { status: 401 })
      if (path.endsWith('/auth/login')) return json({ user: customer })
      if (path.endsWith('/auth/logout')) return new Response(null, { status: 204 })
      if (path.endsWith('/cart') && method === 'GET') return json({ items: [], total: '0.00' })
      if (path.endsWith('/cart/items/product-1')) return json({ items: [{ productId: 'product-1', name: 'Lamp', price: '10.00', quantity: 2, lineTotal: '20.00' }], total: '20.00' })
      if (path.endsWith('/wishlist') && method === 'GET') return json([])
      if (path.endsWith('/wishlist/items/product-1')) return new Response(null, { status: 204 })
      if (path.endsWith('/categories')) return json([{ id: 'cat-1', name: 'Home', slug: 'home' }])
      if (path.includes('/products')) return json([{ id: 'product-1', categoryId: 'cat-1', name: 'Lamp', price: '10.00' }])
      if (path.endsWith('/orders') && method === 'GET') return json([])
      if (path.endsWith('/orders') && method === 'POST') return json({
        id: 'order-1', status: 'pending', createdAt: '2026-12-01T00:00:00Z', total: '20.00',
        recipient: { name: 'QA', phone: '5550100', state: 'CA', postalCode: '90210' },
        items: [{ productId: 'product-1', name: 'Lamp', price: '10.00', quantity: 2, lineTotal: '20.00' }],
      })
      return json({})
    })
    vi.stubGlobal('fetch', fetchMock)
    render(<StoreProvider><MemoryRouter><StoreActions /></MemoryRouter></StoreProvider>)
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('signed-out|false|false|0|0|0|0|'))
    fireEvent.click(screen.getByRole('button', { name: 'Login' }))
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('customer|false|false|0|0|0|0|'))
    fireEvent.click(screen.getByRole('button', { name: 'Set cart' }))
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('|1|0|0|0|'))
    fireEvent.click(screen.getByRole('button', { name: 'Remove cart' }))
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('|0|0|0|0|'))
    fireEvent.click(screen.getByRole('button', { name: 'Toggle wishlist' }))
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('|0|1|0|0|'))
    fireEvent.click(screen.getByRole('button', { name: 'Toggle wishlist' }))
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('|0|0|0|0|'))
    fireEvent.click(screen.getByRole('button', { name: 'Refresh catalog' }))
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('|0|0|1|0|'))
    fireEvent.click(screen.getByRole('button', { name: 'Refresh orders' }))
    fireEvent.click(screen.getByRole('button', { name: 'Create order' }))
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('|1|1|'))
    fireEvent.click(screen.getByRole('button', { name: 'Logout' }))
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('signed-out|false'))
  })

  it('uses local demo state and falls back to demo catalog on network outage', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).endsWith('/auth/me')) return new Response('', { status: 401 })
      if (String(input).endsWith('/categories')) return json([])
      if (String(input).includes('/products')) throw new TypeError('network unavailable')
      return json({})
    })
    vi.stubGlobal('fetch', fetchMock)
    render(<StoreProvider><MemoryRouter><StoreActions /></MemoryRouter></StoreProvider>)
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('signed-out|false|false'))
    fireEvent.click(screen.getByRole('button', { name: 'Refresh catalog' }))
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('signed-out|false|true|0|0|6|0|'))
    fireEvent.click(screen.getByRole('button', { name: 'Enter customer demo' }))
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('customer|true|false|0|0|6|1|'))
    fireEvent.click(screen.getByRole('button', { name: 'Toggle wishlist' }))
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('|true|false|0|1|6|1|'))
    fireEvent.click(screen.getByRole('button', { name: 'Set demo cart' }))
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('|true|false|1|1|6|1|'))
    fireEvent.click(screen.getByRole('button', { name: 'Create order' }))
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('|true|false|0|1|6|2|'))
    fireEvent.click(screen.getByRole('button', { name: 'Enter admin demo' }))
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('admin|true|false|0|0|6|1|'))
    fireEvent.click(screen.getByRole('button', { name: 'Logout' }))
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('signed-out|false'))
  })
})

function json(data: unknown) {
  return new Response(JSON.stringify({ data }), { status: 200, headers: { 'Content-Type': 'application/json' } })
}
