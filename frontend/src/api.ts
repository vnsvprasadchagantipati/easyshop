import type { Cart, CartItem, Category, NewProduct, Order, OrderSummary, Product, Recipient, User, WishlistProduct } from './types'

const BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message) }
}
/** Indicates a failed network connection, not an HTTP error response. */
export class ApiUnavailableError extends Error {
  constructor(message = 'The API could not be reached.') { super(message); this.name = 'ApiUnavailableError' }
}

export function isApiUnavailable(error: unknown): error is ApiUnavailableError {
  return error instanceof ApiUnavailableError
}

type MoneyWire = string | number
type ProductWire = Omit<Product, 'price'> & { price: MoneyWire }
type CartWire = {
  items: (Omit<CartItem, 'price' | 'lineTotal'> & { price: MoneyWire; lineTotal: MoneyWire })[]
  total: MoneyWire
}
type OrderWire = Omit<Order, 'total' | 'items'> & {
  total: MoneyWire
  items: (Omit<CartItem, 'price' | 'lineTotal'> & { price: MoneyWire; lineTotal: MoneyWire })[]
}
type OrderSummaryWire = Omit<OrderSummary, 'total'> & { total: MoneyWire }

function amount(value: MoneyWire): number {
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) throw new Error('The API returned an invalid monetary amount.')
  return parsed
}

function normalizeProduct(product: ProductWire): Product {
  return { ...product, price: amount(product.price) }
}

function normalizeCart(cart: CartWire): Cart {
  return {
    total: amount(cart.total),
    items: cart.items.map(item => ({ ...item, price: amount(item.price), lineTotal: amount(item.lineTotal) })),
  }
}

function normalizeOrderSummary(order: OrderSummaryWire): OrderSummary {
  return { ...order, total: amount(order.total) }
}

function normalizeOrder(order: OrderWire): Order {
  return {
    ...order,
    total: amount(order.total),
    items: order.items.map(item => ({ ...item, price: amount(item.price), lineTotal: amount(item.lineTotal) })),
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${BASE}/api/v1${path}`, {
      ...options,
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...options.headers },
    })
  } catch {
    throw new ApiUnavailableError()
  }
  if (!response.ok) {
    let message = 'Something went wrong. Please try again.'
    try {
      const body = await response.json()
      message = body?.error?.message || message
    } catch { /* keep fallback */ }
    throw new ApiError(response.status, message)
  }
  if (response.status === 204) return undefined as T
  return (await response.json()).data as T
}

export const api = {
  me: () => request<User>('/auth/me'),
  register: (body: { name: string; email: string; phone: string; password: string }) =>
    request<User>('/auth/register', { method: 'POST', body: JSON.stringify(body) }),
  login: (identifier: string, password: string) =>
    request<{ user: User }>('/auth/login', { method: 'POST', body: JSON.stringify({ identifier, password }) }).then(r => r.user),
  logout: () => request<void>('/auth/logout', { method: 'POST' }),
  categories: () => request<Category[]>('/categories'),
  products: async (query: string) => (await request<ProductWire[]>(`/products${query}`)).map(normalizeProduct),
  cart: async () => normalizeCart(await request<CartWire>('/cart')),
  setCartItem: async (productId: string, quantity: number) =>
    normalizeCart(await request<CartWire>(`/cart/items/${productId}`, { method: 'PUT', body: JSON.stringify({ quantity }) })),
  removeCartItem: (productId: string) => request<void>(`/cart/items/${productId}`, { method: 'DELETE' }),
  wishlist: async () => (await request<WishlistProduct[]>('/wishlist')).map(item => ({ ...item, price: amount(item.price) })),
  addWishlist: (productId: string) => request<void>(`/wishlist/items/${productId}`, { method: 'PUT' }),
  removeWishlist: (productId: string) => request<void>(`/wishlist/items/${productId}`, { method: 'DELETE' }),
  checkout: async (recipient: Recipient) => normalizeOrder(await request<OrderWire>('/orders', { method: 'POST', body: JSON.stringify({ recipient }) })),
  orders: async () => (await request<OrderSummaryWire[]>('/orders')).map(normalizeOrderSummary),
  order: async (id: string) => normalizeOrder(await request<OrderWire>(`/orders/${id}`)),
  adminProducts: async () => (await request<ProductWire[]>('/admin/products')).map(normalizeProduct),
  saveProduct: async (product: NewProduct, id?: string) =>
    normalizeProduct(await request<ProductWire>(id
      ? `/admin/products/${id}`
      : '/admin/products', { method: id ? 'PATCH' : 'POST', body: JSON.stringify(product) })),
  adminCategories: () => request<Category[]>('/admin/categories'),
  saveCategory: (name: string, id?: string) => id
    ? request<Category>(`/admin/categories/${id}`, { method: 'PATCH', body: JSON.stringify({ name }) })
    : request<Category>('/admin/categories', { method: 'POST', body: JSON.stringify({ name }) }),
  adminOrders: async () => (await request<(OrderSummaryWire & { recipientName: string })[]>('/admin/orders')).map(normalizeOrderSummary),
  updateStatus: async (id: string, status: string) =>
    normalizeOrder(await request<OrderWire>(`/admin/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) })),
}
