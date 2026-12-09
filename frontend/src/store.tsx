/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, ApiError, isApiUnavailable } from './api'
import { demoCategories, demoOrders, demoProducts } from './data/demo'
import type { Cart, Category, Order, OrderSummary, Product, User, WishlistProduct } from './types'

interface Store {
  user: User | null
  loading: boolean
  demoMode: boolean
  catalogOffline: boolean
  storeError: string
  cart: Cart
  wishlist: string[]
  wishlistProducts: WishlistProduct[]
  categories: Category[]
  products: Product[]
  orders: OrderSummary[]
  login: (identifier: string, password: string) => Promise<void>
  register: (data: { name: string; email: string; phone: string; password: string }) => Promise<void>
  enterDemo: (role: 'customer' | 'admin') => void
  logout: () => Promise<void>
  setCart: (productId: string, quantity: number) => Promise<void>
  removeCart: (productId: string) => Promise<void>
  toggleWishlist: (productId: string) => Promise<void>
  refreshCatalog: (params?: string) => Promise<void>
  refreshOrders: () => Promise<void>
  createOrder: (recipient: import('./types').Recipient) => Promise<Order>
  setAdminProducts: (products: Product[]) => void
  setAdminCategories: (categories: Category[]) => void
  setDemoOrders: (orders: OrderSummary[]) => void
}

const Context = createContext<Store | null>(null)
export function StoreProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [demoMode, setDemoMode] = useState(false)
  const [catalogOffline, setCatalogOffline] = useState(false)
  const [storeError, setStoreError] = useState('')
  const [cart, setCartState] = useState<Cart>({ items: [], total: 0 })
  const [wishlist, setWishlist] = useState<string[]>([])
  const [wishlistProducts, setWishlistProducts] = useState<WishlistProduct[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [orders, setOrders] = useState<OrderSummary[]>([])

  const hydrateCustomerData = async () => {
    const [persistedCart, persistedWishlist] = await Promise.all([api.cart(), api.wishlist()])
    setCartState(persistedCart)
    setWishlist(persistedWishlist.map(item => item.productId))
    setWishlistProducts(persistedWishlist)
  }
  const clearCustomerState = () => {
    setCartState({ items: [], total: 0 })
    setWishlist([])
    setWishlistProducts([])
    setOrders([])
  }

  useEffect(() => {
    let active = true
    api.me().then(async currentUser => {
      if (!active) return
      setUser(currentUser)
      if (currentUser.role === 'customer') {
        try { await hydrateCustomerData() }
        catch (error) { if (active) setStoreError(error instanceof Error ? error.message : 'Unable to load your cart and wishlist.') }
      }
    }).catch(error => {
      if (!active) return
      setUser(null)
      if (!(error instanceof ApiError && error.status === 401)) {
        setStoreError(error instanceof Error ? error.message : 'Unable to restore your session.')
      }
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
    // Load the current session once at application startup.
  }, [])
  const login = async (identifier: string, password: string) => {
    clearCustomerState()
    setUser(null)
    setStoreError('')
    const authenticatedUser = await api.login(identifier, password)
    setUser(authenticatedUser)
    if (authenticatedUser.role === 'customer') {
      try { await hydrateCustomerData() }
      catch (error) { setStoreError(error instanceof Error ? error.message : 'Unable to load your cart and wishlist.') }
    }
  }
  const register = async (data: { name: string; email: string; phone: string; password: string }) => {
    await api.register(data)
    await login(data.email, data.password)
  }
  const enterDemo = (role: 'customer' | 'admin') => {
    setDemoMode(true)
    setCatalogOffline(false)
    setUser(role === 'admin'
      ? { id: 'demo-admin', name: 'Demo Admin', email: 'admin-demo@example.com', phone: '', role: 'admin' }
      : { id: 'demo-customer', name: 'Demo Customer', email: 'customer-demo@example.com', phone: '', role: 'customer' })
    setCategories(demoCategories)
    setProducts(demoProducts)
    setOrders(demoOrders)
    setCartState({ items: [], total: 0 })
    setWishlist([])
    setWishlistProducts([])
    setStoreError('')
  }
  const logout = async () => {
    setUser(null)
    clearCustomerState()
    setStoreError('')
    if (!demoMode) {
      try { await api.logout() } catch { /* local sign-out remains available */ }
    }
    if (demoMode) setDemoMode(false)
  }
  const setCart = async (productId: string, quantity: number) => {
    if (demoMode) {
      const product = products.find(p => p.id === productId)
      if (!product) return
      setCartState(prev => {
        const existing = prev.items.find(i => i.productId === productId)
        const items = existing
          ? prev.items.map(i => i.productId === productId ? { ...i, quantity, lineTotal: quantity * i.price } : i)
          : [...prev.items, { productId, name: product.name, price: product.price, quantity, lineTotal: quantity * product.price }]
        return { items, total: items.reduce((sum, i) => sum + i.lineTotal, 0) }
      })
      return
    }
    setCartState(await api.setCartItem(productId, quantity))
  }
  const removeCart = async (productId: string) => {
    if (demoMode) {
      setCartState(prev => {
        const items = prev.items.filter(i => i.productId !== productId)
        return { items, total: items.reduce((sum, i) => sum + i.lineTotal, 0) }
      })
      return
    }
    await api.removeCartItem(productId)
    setCartState(await api.cart())
  }
  const toggleWishlist = async (productId: string) => {
    const removing = wishlist.includes(productId)
    if (!demoMode) {
      if (removing) await api.removeWishlist(productId)
      else await api.addWishlist(productId)
    }
    setWishlist(prev => removing ? prev.filter(id => id !== productId) : [...prev, productId])
    if (removing) {
      setWishlistProducts(prev => prev.filter(item => item.productId !== productId))
    } else {
      const product = products.find(item => item.id === productId)
      if (product) {
        setWishlistProducts(prev => prev.some(item => item.productId === productId) ? prev : [
          ...prev,
          { productId: product.id, name: product.name, categoryId: product.categoryId, price: product.price },
        ])
      }
    }
  }
  const refreshCatalog = async (params = '') => {
    if (demoMode) { setCategories(demoCategories); setProducts(demoProducts); return }
    try {
      const [cats, prods] = await Promise.all([api.categories(), api.products(params)])
      setCategories(cats); setProducts(prods)
      setCatalogOffline(false)
    } catch (error) {
      if (!import.meta.env.DEV || !isApiUnavailable(error)) throw error
      setCategories(demoCategories); setProducts(demoProducts)
      setCatalogOffline(true)
    }
  }
  const refreshOrders = async () => {
    if (demoMode) return
    setOrders(await api.orders())
  }
  const createOrder = async (recipient: import('./types').Recipient) => {
    if (demoMode) {
      const order: Order = { id: `ES-${Date.now().toString().slice(-6)}`, status: 'pending', createdAt: new Date().toISOString(), recipient, items: cart.items, total: cart.total }
      setOrders(prev => [order, ...prev]); setCartState({ items: [], total: 0 })
      return order
    }
    const order = await api.checkout(recipient)
    setCartState({ items: [], total: 0 })
    setOrders(prev => [order, ...prev])
    return order
  }
  const value: Store = { user, loading, demoMode, catalogOffline, storeError, cart, wishlist, wishlistProducts, categories, products, orders, login, register, enterDemo, logout, setCart, removeCart, toggleWishlist, refreshCatalog, refreshOrders, createOrder, setAdminProducts: setProducts, setAdminCategories: setCategories, setDemoOrders: setOrders }
  return <Context.Provider value={value}>{children}</Context.Provider>
}
export function useStore() {
  const store = useContext(Context)
  if (!store) throw new Error('useStore must be used inside StoreProvider')
  return store
}
