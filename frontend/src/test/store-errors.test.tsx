import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi, afterEach } from 'vitest'
import { StoreProvider, useStore } from '../store'

function StoreActions() {
  const store = useStore()
  const [message, setMessage] = React.useState('No operation yet')
  const attempt = (action: () => Promise<unknown>) => async () => {
    try { await action(); setMessage('Operation succeeded') }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Operation failed') }
  }
  return <div>
    <button onClick={attempt(() => store.login('person@example.com', 'Password1') )}>Try login</button>
    <button onClick={attempt(() => store.register({ name: 'Person', email: 'person@example.com', phone: '5550100', password: 'Password1' }))}>Try register</button>
    <button onClick={attempt(() => store.createOrder({ name: 'Person', phone: '5550100', state: 'CA', postalCode: '90210' }))}>Try checkout</button>
    <span>{message}</span>
    <span>{store.user ? 'Signed in' : 'Not signed in'}</span>
    <span>{store.orders.length > 1 ? 'Order created' : 'No new order'}</span>
    <span>Cart total: {store.cart.total}</span>
    <span>Wishlist: {store.wishlist.join(',')}</span>
  </div>
}

function CustomerSessionActions() {
  const store = useStore()
  const [message, setMessage] = React.useState('')
  const attempt = (action: () => Promise<unknown>) => () => {
    void action().catch(error => setMessage(error instanceof Error ? error.message : 'Operation failed'))
  }
  return <div>
    <button onClick={attempt(() => store.login('a@example.test', 'Password1'))}>Sign in customer A</button>
    <button onClick={attempt(() => store.refreshOrders())}>Load customer orders</button>
    <button onClick={attempt(() => store.logout())}>Sign out</button>
    <button onClick={attempt(() => store.login('b@example.test', 'wrong-password'))}>Try failed customer B sign-in</button>
    <button onClick={attempt(() => store.login('b@example.test', 'Password1'))}>Sign in customer B</button>
    <span>{store.user?.email ?? 'Signed out'}</span>
    <span>Cart total: {store.cart.total}</span>
    <span>Wishlist: {store.wishlist.join(',') || 'none'}</span>
    <span>Orders: {store.orders.map(order => order.id).join(',') || 'none'}</span>
    <span role="alert">{message}</span>
  </div>
}

describe('store API error handling', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('does not turn invalid login or duplicate registration into a demo sign-in', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const path = String(input)
      const status = path.endsWith('/auth/me') ? 401 : path.endsWith('/auth/login') ? 401 : 409
      return new Response(JSON.stringify({ error: { code: 'AUTH_ERROR', message: status === 409 ? 'Email already exists.' : 'Invalid credentials.' } }), {
        status, headers: { 'Content-Type': 'application/json' },
      })
    }))
    render(<StoreProvider><StoreActions /></StoreProvider>)
    fireEvent.click(screen.getByText('Try login'))
    await screen.findByText('Invalid credentials.')
    expect(screen.getByText('Not signed in')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Try register'))
    await screen.findByText('Email already exists.')
    expect(screen.getByText('Not signed in')).toBeInTheDocument()
  })

  it('does not create a successful local order after checkout receives a 422', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const status = String(input).endsWith('/auth/me') ? 401 : 422
      return new Response(JSON.stringify({ error: { code: 'VALIDATION_ERROR', message: 'Recipient postal code is invalid.' } }), {
        status, headers: { 'Content-Type': 'application/json' },
      })
    }))
    render(<StoreProvider><StoreActions /></StoreProvider>)
    fireEvent.click(screen.getByText('Try checkout'))
    await waitFor(() => expect(screen.getByText('Recipient postal code is invalid.')).toBeInTheDocument())
    expect(screen.getByText('No new order')).toBeInTheDocument()
  })

  it('hydrates persisted cart and wishlist for an existing session', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const path = String(input)
      if (path.endsWith('/auth/me')) return json({ id: 'customer-1', name: 'Person', email: 'person@example.com', phone: '5550100', role: 'customer' })
      if (path.endsWith('/cart')) return json({ items: [{ productId: 'p1', name: 'Item', price: '18.50', quantity: 2, lineTotal: '37.00', isAvailable: true }], total: '37.00' })
      if (path.endsWith('/wishlist')) return json([{ productId: 'p2', name: 'Saved', price: '12.25', categoryId: 'cat1' }])
      return json({})
    }))
    render(<StoreProvider><StoreActions /></StoreProvider>)
    await screen.findByText('Signed in')
    await screen.findByText('Cart total: 37')
    expect(screen.getByText('Wishlist: p2')).toBeInTheDocument()
  })

  it('logs in after registration and hydrates persisted customer data', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const path = String(input)
      if (path.endsWith('/auth/me')) return new Response('', { status: 401 })
      if (path.endsWith('/auth/register')) return json({ id: 'customer-2', name: 'Person', email: 'person@example.com', phone: '5550100', role: 'customer' })
      if (path.endsWith('/auth/login')) return json({ user: { id: 'customer-2', name: 'Person', email: 'person@example.com', phone: '5550100', role: 'customer' } })
      if (path.endsWith('/cart')) return json({ items: [], total: '0.00' })
      if (path.endsWith('/wishlist')) return json([{ productId: 'saved-1', name: 'Saved', price: '12.25', categoryId: 'cat1' }])
      return json({})
    })
    vi.stubGlobal('fetch', fetchMock)
    render(<StoreProvider><StoreActions /></StoreProvider>)
    fireEvent.click(screen.getByText('Try register'))
    await screen.findByText('Wishlist: saved-1')
    const calls = fetchMock.mock.calls.map(([url]) => String(url))
    expect(calls.findIndex(url => url.endsWith('/auth/register'))).toBeLessThan(calls.findIndex(url => url.endsWith('/auth/login')))
    expect(calls.some(url => url.endsWith('/cart'))).toBe(true)
    expect(calls.some(url => url.endsWith('/wishlist'))).toBe(true)
  })

  it('clears customer A data on logout and keeps it isolated through failed and subsequent sign-in', async () => {
    let activeCustomer: 'a' | 'b' | null = null
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input)
      if (path.endsWith('/auth/me')) return apiError(401, 'Not signed in.')
      if (path.endsWith('/auth/login')) {
        const credentials = JSON.parse(String(init?.body)) as { identifier: string; password: string }
        if (credentials.identifier.startsWith('b@') && credentials.password === 'wrong-password') {
          return apiError(401, 'Invalid credentials.')
        }
        activeCustomer = credentials.identifier.startsWith('a@') ? 'a' : 'b'
        const user = activeCustomer === 'a'
          ? { id: 'customer-a', name: 'Customer A', email: 'a@example.test', phone: '5550101', role: 'customer' }
          : { id: 'customer-b', name: 'Customer B', email: 'b@example.test', phone: '5550102', role: 'customer' }
        return json({ user })
      }
      if (path.endsWith('/auth/logout')) {
        activeCustomer = null
        return new Response(null, { status: 204 })
      }
      if (path.endsWith('/cart')) {
        return activeCustomer === 'a'
          ? json({ items: [{ productId: 'a-item', name: 'A item', price: '25.00', quantity: 1, lineTotal: '25.00' }], total: '25.00' })
          : json({ items: [], total: '0.00' })
      }
      if (path.endsWith('/wishlist')) {
        return activeCustomer === 'a'
          ? json([{ productId: 'a-saved', name: 'A saved item', categoryId: 'cat-a', price: '12.00' }])
          : json([])
      }
      if (path.endsWith('/orders')) {
        if (activeCustomer === 'a') return json([{ id: 'order-a', status: 'pending', createdAt: '2026-01-01T00:00:00.000Z', total: '25.00' }])
        if (activeCustomer === 'b') return json([{ id: 'order-b', status: 'processing', createdAt: '2026-01-02T00:00:00.000Z', total: '15.00' }])
      }
      return json({})
    })
    vi.stubGlobal('fetch', fetchMock)
    render(<StoreProvider><CustomerSessionActions /></StoreProvider>)

    await screen.findByText('Signed out')
    fireEvent.click(screen.getByText('Sign in customer A'))
    await screen.findByText('Cart total: 25')
    expect(await screen.findByText('Wishlist: a-saved')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Load customer orders'))
    expect(await screen.findByText('Orders: order-a')).toBeInTheDocument()

    fireEvent.click(screen.getByText('Sign out'))
    await screen.findByText('Cart total: 0')
    expect(screen.getByText('Signed out')).toBeInTheDocument()
    expect(screen.getByText('Wishlist: none')).toBeInTheDocument()
    expect(screen.getByText('Orders: none')).toBeInTheDocument()

    fireEvent.click(screen.getByText('Try failed customer B sign-in'))
    expect(await screen.findByText('Invalid credentials.')).toBeInTheDocument()
    expect(screen.getByText('Cart total: 0')).toBeInTheDocument()
    expect(screen.getByText('Orders: none')).toBeInTheDocument()

    fireEvent.click(screen.getByText('Sign in customer B'))
    await screen.findByText('b@example.test')
    expect(screen.getByText('Cart total: 0')).toBeInTheDocument()
    expect(screen.getByText('Wishlist: none')).toBeInTheDocument()
    expect(screen.getByText('Orders: none')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Load customer orders'))
    expect(await screen.findByText('Orders: order-b')).toBeInTheDocument()
    expect(screen.queryByText('Orders: order-a')).not.toBeInTheDocument()
  })
})

function json(data: unknown) {
  return new Response(JSON.stringify({ data }), { status: 200, headers: { 'Content-Type': 'application/json' } })
}

function apiError(status: number, message: string) {
  return new Response(JSON.stringify({ error: { message } }), { status, headers: { 'Content-Type': 'application/json' } })
}
