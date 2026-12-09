import { describe, expect, it, vi, afterEach } from 'vitest'
import { api } from '../api'

describe('API client', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('uses the credentials option for session cookies', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } })))
    await api.categories()
    expect(fetch).toHaveBeenCalledWith('/api/v1/categories', expect.objectContaining({ credentials: 'include' }))
  })
  it('submits only confirmed recipient fields at checkout', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: {
      id: 'o1', status: 'pending', createdAt: '2026-12-01T00:00:00.000Z',
      recipient: { name: 'Alex', phone: '5550100', state: 'California', postalCode: '90210' },
      items: [], total: '0.00',
    } }), { status: 201, headers: { 'Content-Type': 'application/json' } }))
    vi.stubGlobal('fetch', fetchMock)
    await api.checkout({ name: 'Alex', phone: '5550100', state: 'California', postalCode: '90210' })
    const [, options] = fetchMock.mock.calls[0]
    expect(JSON.parse(options.body)).toEqual({ recipient: { name: 'Alex', phone: '5550100', state: 'California', postalCode: '90210' } })
  })
  it('normalizes backend decimal-string amounts and omits unsupported product fields', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: { id: 'p1', name: 'Item', categoryId: 'cat1', price: '19.95' } }), { status: 201, headers: { 'Content-Type': 'application/json' } }))
    vi.stubGlobal('fetch', fetchMock)
    const product = await api.saveProduct({ name: 'Item', categoryId: 'cat1', price: 19.95 })
    const [, options] = fetchMock.mock.calls[0]
    expect(product.price).toBe(19.95)
    expect(JSON.parse(options.body)).not.toHaveProperty('active')
  })
  it('preserves admin summary recipientName and normalizes summary totals', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: [{ id: 'order-1', status: 'pending', createdAt: '2026-12-01T00:00:00.000Z', recipientName: 'Alex Morgan', total: '29.90' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } })))
    const [order] = await api.adminOrders()
    expect(order.recipientName).toBe('Alex Morgan')
    expect(order.total).toBe(29.9)
  })
  it('uses the customer order-detail endpoint for full recipient and item snapshots', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: {
      id: 'order-1', status: 'shipped', createdAt: '2026-12-01T00:00:00.000Z',
      recipient: { name: 'Alex Morgan', phone: '5550100', state: 'CA', postalCode: '90210' },
      items: [{ productId: 'p1', name: 'Item', price: '3.50', quantity: 2, lineTotal: '7.00' }],
      total: '7.00',
    } }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    vi.stubGlobal('fetch', fetchMock)
    const order = await api.order('order-1')
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/orders/order-1', expect.any(Object))
    expect(order.recipient.name).toBe('Alex Morgan')
    expect(order.items[0].lineTotal).toBe(7)
    expect(order.total).toBe(7)
  })
})
