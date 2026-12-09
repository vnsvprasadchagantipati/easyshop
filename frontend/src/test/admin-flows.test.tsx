import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AdminPage } from '../pages/AdminPage'
import { StoreProvider, useStore } from '../store'
import { demoCategories, demoOrders, demoProducts } from '../data/demo'

function AdminDemoControl() {
  const { enterDemo, loading } = useStore()
  const navigate = useNavigate()
  return <div>
    <span>{loading ? 'loading' : 'ready'}</span>
    <button onClick={() => { enterDemo('admin'); navigate('/admin') }}>Enter admin demo</button>
  </div>
}

describe('admin management flows', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('creates catalog entries and updates an order status through admin APIs', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input)
      const method = init?.method || 'GET'
      if (path.endsWith('/auth/me')) return json({ id: 'admin-1', name: 'Admin', email: 'a@example.com', phone: '5550100', role: 'admin' })
      if (path.endsWith('/admin/products') && method === 'GET') return json(demoProducts)
      if (path.endsWith('/admin/categories') && method === 'GET') return json(demoCategories)
      if (path.endsWith('/admin/orders') && method === 'GET') return json(demoOrders)
      if (path.endsWith('/admin/products') && method === 'POST') return json({ ...demoProducts[0], ...JSON.parse(String(init?.body)), id: 'new-product' })
      if (path.endsWith('/admin/categories') && method === 'POST') return json({ id: 'new-category', name: 'Office', slug: 'office' })
      if (path.endsWith('/admin/orders/ES-1048/status') && method === 'PATCH') {
        return json({ ...demoOrders[0], status: JSON.parse(String(init?.body)).status })
      }
      return json({})
    })
    vi.stubGlobal('fetch', fetchMock)
    render(<StoreProvider><AdminPage /></StoreProvider>)

    await screen.findByText('Cloud Knit Sneakers')
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'New lamp' } })
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'cat-home' } })
    fireEvent.change(screen.getByLabelText('Price'), { target: { value: '25.50' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add product' }))
    expect(await screen.findByText('Product added.')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/admin/products', expect.objectContaining({ method: 'POST' }))

    fireEvent.click(screen.getByRole('button', { name: 'Categories' }))
    fireEvent.change(screen.getByLabelText('Category name'), { target: { value: 'Office' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add category' }))
    expect(await screen.findByText('Category added.')).toBeInTheDocument()
    expect(screen.getByText('/office')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Orders' }))
    fireEvent.change(screen.getByLabelText('Status for order ES-1048'), { target: { value: 'processing' } })
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/admin/orders/ES-1048/status',
      expect.objectContaining({ method: 'PATCH' }),
    ))
    expect(await screen.findByText('Order status updated.')).toBeInTheDocument()
  })

  it('supports offline admin product/category editing and order status changes', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 401 })))
    render(
      <StoreProvider>
        <MemoryRouter initialEntries={['/login']}>
          <AdminDemoControl />
          <Routes><Route path="/login" element={<p>Sign in</p>} /><Route path="/admin" element={<AdminPage />} /></Routes>
        </MemoryRouter>
      </StoreProvider>,
    )
    await screen.findByText('ready')
    fireEvent.click(screen.getByRole('button', { name: 'Enter admin demo' }))

    const row = await screen.findByText('Cloud Knit Sneakers').then(node => node.closest('article')!)
    fireEvent.click(within(row).getByRole('button', { name: 'Edit' }))
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Updated sneaker' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('Product updated.')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Categories' }))
    fireEvent.change(screen.getByLabelText('Category name'), { target: { value: 'Workwear' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add category' }))
    expect(await screen.findByText('Category added.')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Orders' }))
    fireEvent.change(screen.getByLabelText('Status for order ES-1048'), { target: { value: 'cancelled' } })
    expect(await screen.findByText('Order status updated.')).toBeInTheDocument()
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('shows an admin load error and offers a local preview fallback', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).endsWith('/auth/me')) return json({ id: 'admin-1', name: 'Admin', email: 'a@example.com', phone: '5550100', role: 'admin' })
      return new Response(JSON.stringify({ error: { message: 'Admin data unavailable.' } }), { status: 503 })
    })
    vi.stubGlobal('fetch', fetchMock)
    render(<StoreProvider><AdminPage /></StoreProvider>)
    expect(await screen.findByRole('alert')).toHaveTextContent('Admin data unavailable.')
    fireEvent.click(screen.getByRole('button', { name: 'Launch offline admin preview' }))
    expect(await screen.findByText(/DEMO ADMIN/)).toBeInTheDocument()
    expect(screen.getByText('Cloud Knit Sneakers')).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Fashion' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Categories' }))
    expect(screen.getByText('/fashion')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Orders' }))
    expect(screen.getByText('#ES-1048')).toBeInTheDocument()
  })
})

function json(data: unknown) {
  return new Response(JSON.stringify({ data }), { status: 200, headers: { 'Content-Type': 'application/json' } })
}
