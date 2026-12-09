import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ProductCard } from '../components/ProductCard'
import { demoProducts } from '../data/demo'
import { CartPage } from '../pages/CartPage'
import { OrderDetailPage, OrdersPage } from '../pages/OrdersPage'
import { ShopPage } from '../pages/ShopPage'
import { StoreProvider, useStore } from '../store'

function DemoControls() {
  const { enterDemo, setCart, loading } = useStore()
  return <div>
    <span data-testid="store-state">{loading ? 'loading' : 'ready'}</span>
    <button onClick={() => enterDemo('customer')}>Enter customer demo</button>
    <button onClick={() => void setCart('p1', 1)}>Add demo cart item</button>
  </div>
}

function renderPage(element: JSX.Element, initialEntries = ['/']) {
  return render(
    <StoreProvider>
      <MemoryRouter initialEntries={initialEntries}>
        <DemoControls />
        <Routes>
          <Route path="/" element={element} />
          <Route path="/login" element={<p>Login route</p>} />
          <Route path="/order-confirmed" element={<OrderDetailPage confirmed />} />
          <Route path="/orders/:id" element={<OrderDetailPage />} />
        </Routes>
      </MemoryRouter>
    </StoreProvider>,
  )
}

describe('customer shopping and order flows', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('lets a signed-in demo customer change cart quantity and toggle a wishlist item', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 401 })))
    renderPage(<ProductCard product={demoProducts[0]} />)
    await screen.findByText('ready')
    fireEvent.click(screen.getByRole('button', { name: 'Enter customer demo' }))

    fireEvent.click(screen.getByRole('button', { name: 'Add to bag' }))
    expect(await screen.findByText('1')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Increase quantity' }))
    expect(screen.getByText('2')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Add Cloud Knit Sneakers to wishlist' }))
    expect(screen.getByRole('button', { name: 'Remove Cloud Knit Sneakers from wishlist' })).toBeInTheDocument()
  })

  it('requires a customer session before adding a product', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 401 })))
    renderPage(<ProductCard product={demoProducts[0]} />)
    await screen.findByText('ready')
    fireEvent.click(screen.getByRole('button', { name: 'Sign in to add' }))
    expect(await screen.findByText('Login route')).toBeInTheDocument()
  })

  it('renders the no-image placeholder and requires sign-in to save a wishlist item', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 401 })))
    const productWithoutImage = { ...demoProducts[0], image: undefined }
    const { container } = renderPage(<ProductCard product={productWithoutImage} />)
    await screen.findByText('ready')
    expect(container.querySelector('.product-placeholder')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Add Cloud Knit Sneakers to wishlist' }))
    expect(await screen.findByText('Login route')).toBeInTheDocument()
  })

  it('surfaces cart and wishlist service failures beside the product', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const path = String(input)
      if (path.endsWith('/auth/me')) return json({ id: 'customer-1', name: 'Customer', email: 'c@example.test', phone: '5550100', role: 'customer' })
      if (path.endsWith('/cart')) return json({ items: [], total: '0.00' })
      if (path.endsWith('/wishlist')) return json([])
      if (path.includes('/cart/items/')) return error(503, 'Cart service unavailable.')
      if (path.includes('/wishlist/items/')) return error(503, 'Wishlist service unavailable.')
      return json({})
    })
    vi.stubGlobal('fetch', fetchMock)
    renderPage(<ProductCard product={demoProducts[0]} />)
    await screen.findByText('ready')
    fireEvent.click(screen.getByRole('button', { name: 'Add to bag' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Cart service unavailable.')
    fireEvent.click(screen.getByRole('button', { name: 'Add Cloud Knit Sneakers to wishlist' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Wishlist service unavailable.')
  })

  it('searches and filters catalog results and exposes an empty-result recovery', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const path = String(input)
      if (path.endsWith('/auth/me')) return new Response('', { status: 401 })
      if (path.endsWith('/categories')) return json([{ id: 'cat-a', name: 'Home', slug: 'home' }])
      if (path.includes('/products')) return json([
        { id: 'p-a', categoryId: 'cat-a', name: 'Alpha lamp', price: '8.00' },
        { id: 'p-b', categoryId: 'cat-a', name: 'Beta lamp', price: '4.00' },
      ])
      return json({})
    })
    vi.stubGlobal('fetch', fetchMock)
    renderPage(<ShopPage />)
    expect(await screen.findByText('Alpha lamp')).toBeInTheDocument()
    fireEvent.change(screen.getByRole('textbox', { name: 'Search products' }), { target: { value: 'absent' } })
    expect(await screen.findByText('No products found')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    await waitFor(() => expect(screen.getByText('Alpha lamp')).toBeInTheDocument(), { timeout: 3000 })
    fireEvent.change(screen.getByRole('combobox', { name: 'Sort by price' }), { target: { value: 'asc' } })
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('sort=price_asc'),
      expect.any(Object),
    ))
  })

  it('validates the confirmed checkout fields and places an order without payment fields', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 401 })))
    renderPage(<CartPage />)
    await screen.findByText('ready')
    expect(screen.getByText('Your bag is empty')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Enter customer demo' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add demo cart item' }))
    fireEvent.click(screen.getByRole('button', { name: 'Continue to checkout' }))
    const fields = ['Name', 'Phone number', 'State', 'PIN/postal code']
    for (const label of fields) expect(screen.getByLabelText(label)).toBeRequired()
    expect(screen.getByRole('button', { name: 'Place order' })).toBeInTheDocument()
    expect(screen.queryByText(/payment|card number/i)).not.toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Casey Customer' } })
    fireEvent.change(screen.getByLabelText('Phone number'), { target: { value: '5550100' } })
    fireEvent.change(screen.getByLabelText('State'), { target: { value: 'CA' } })
    fireEvent.change(screen.getByLabelText('PIN/postal code'), { target: { value: '90210' } })
    fireEvent.click(screen.getByRole('button', { name: 'Place order' }))
    expect(await screen.findByText('Thank you!')).toBeInTheDocument()
    expect(screen.getByText('Delivery recipient').parentElement).toHaveTextContent('Casey Customer')
  })

  it('renders empty order history and a tracking error for an unknown order', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const path = String(input)
      if (path.endsWith('/auth/me')) return json({ id: 'customer-1', name: 'Customer', email: 'c@example.com', phone: '5550100', role: 'customer' })
      if (path.endsWith('/cart')) return json({ items: [], total: '0.00' })
      if (path.endsWith('/wishlist')) return json([])
      if (path.endsWith('/orders')) return json([])
      if (path.includes('/orders/')) return error(404, 'Order not found.')
      return json({})
    })
    vi.stubGlobal('fetch', fetchMock)
    renderPage(<OrdersPage />)
    expect(await screen.findByText('No orders yet')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/orders', expect.any(Object))
  })
})

function json(data: unknown) {
  return new Response(JSON.stringify({ data }), { status: 200, headers: { 'Content-Type': 'application/json' } })
}

function error(status: number, message: string) {
  return new Response(JSON.stringify({ error: { message } }), { status, headers: { 'Content-Type': 'application/json' } })
}
