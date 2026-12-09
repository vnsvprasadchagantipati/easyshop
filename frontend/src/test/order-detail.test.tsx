import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { OrderDetailPage } from '../pages/OrdersPage'
import { StoreProvider } from '../store'

describe('customer order tracking detail', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('fetches full order details for a summary-only history entry', async () => {
    const orderId = '00000000-0000-4000-8000-000000000001'
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const path = String(input)
      if (path.endsWith('/auth/me')) return new Response('', { status: 401 })
      if (path.endsWith(`/orders/${orderId}`)) return new Response(JSON.stringify({ data: {
        id: orderId, status: 'shipped', createdAt: '2026-12-01T00:00:00.000Z', total: '7.00',
        recipient: { name: 'Alex Morgan', phone: '5550100', state: 'CA', postalCode: '90210' },
        items: [{ productId: 'p1', name: 'Snapshot item', price: '3.50', quantity: 2, lineTotal: '7.00' }],
      } }), { status: 200, headers: { 'Content-Type': 'application/json' } })
      return new Response('', { status: 404 })
    })
    vi.stubGlobal('fetch', fetchMock)
    const { container } = render(
      <StoreProvider>
        <MemoryRouter initialEntries={[`/orders/${orderId}`]}>
          <Routes><Route path="/orders/:id" element={<OrderDetailPage />} /></Routes>
        </MemoryRouter>
      </StoreProvider>,
    )
    expect(await screen.findByText('Snapshot item × 2')).toBeInTheDocument()
    expect(container.querySelector('.recipient-summary')).toHaveTextContent('Alex Morgan')
    expect(fetchMock).toHaveBeenCalledWith(`/api/v1/orders/${orderId}`, expect.any(Object))
  })
})
