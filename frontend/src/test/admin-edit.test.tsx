import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AdminPage } from '../pages/AdminPage'
import { StoreProvider } from '../store'
import { demoCategories, demoOrders, demoProducts } from '../data/demo'

describe('admin catalog editing', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('saves edits to an existing product and category using their update endpoints', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input)
      const method = init?.method || 'GET'
      if (path.endsWith('/auth/me')) return new Response('', { status: 401 })
      if (path.endsWith('/admin/products') && method === 'GET') return json(demoProducts)
      if (path.endsWith('/admin/categories') && method === 'GET') return json(demoCategories)
      if (path.endsWith('/admin/orders') && method === 'GET') return json(demoOrders)
      if (path.endsWith('/admin/products/p1') && method === 'PATCH') {
        const body = JSON.parse(String(init?.body))
        return json({ ...demoProducts[0], ...body })
      }
      if (path.endsWith('/admin/categories/cat-fashion') && method === 'PATCH') {
        const body = JSON.parse(String(init?.body))
        return json({ ...demoCategories[0], ...body, slug: 'everyday-style' })
      }
      return json({})
    })
    vi.stubGlobal('fetch', fetchMock)
    render(<StoreProvider><AdminPage /></StoreProvider>)

    const productRow = await screen.findByText('Cloud Knit Sneakers').then(node => node.closest('article')!)
    fireEvent.click(within(productRow).getByRole('button', { name: 'Edit' }))
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Cloud Knit Updated' } })
    fireEvent.change(screen.getByLabelText('Price'), { target: { value: '99' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await screen.findByText('Product updated.')
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/admin/products/p1',
      expect.objectContaining({ method: 'PATCH' }),
    ))
    expect(screen.getByLabelText('Name')).toHaveValue('')

    fireEvent.click(screen.getByRole('button', { name: 'Categories' }))
    const categoryRow = await screen.findByText('/fashion').then(node => node.closest('article')!)
    fireEvent.click(within(categoryRow).getByRole('button', { name: 'Edit' }))
    fireEvent.change(screen.getByLabelText('Category name'), { target: { value: 'Everyday Style' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await screen.findByText('Category updated.')
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/admin/categories/cat-fashion',
      expect.objectContaining({ method: 'PATCH' }),
    ))
    expect(screen.getByLabelText('Category name')).toHaveValue('')
  })
})

function json(data: unknown) {
  return new Response(JSON.stringify({ data }), { status: 200, headers: { 'Content-Type': 'application/json' } })
}
