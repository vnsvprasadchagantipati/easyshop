import { useEffect, useState, type FormEvent } from 'react'
import { api } from '../api'
import { useStore } from '../store'
import type { Category, Product } from '../types'
import { formatAmount } from '../format'

type AdminTab = 'products' | 'categories' | 'orders'
const blankProduct = { name: '', categoryId: '', price: '', description: '' }

export function AdminPage() {
  const store = useStore()
  const [tab, setTab] = useState<AdminTab>('products')
  const [products, setProducts] = useState<Product[]>(store.products)
  const [categories, setCategories] = useState<Category[]>(store.categories)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [editingProduct, setEditingProduct] = useState<string | null>(null)
  const [editingCategory, setEditingCategory] = useState<string | null>(null)
  const [productForm, setProductForm] = useState(blankProduct)
  const [categoryName, setCategoryName] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (store.demoMode) {
      setProducts(store.products)
      setCategories(store.categories)
      setError('')
      setNotice('')
      setBusy(false)
      return
    }
    let active = true
    setBusy(true)
    Promise.all([api.adminProducts(), api.adminCategories(), api.adminOrders()])
      .then(([nextProducts, nextCategories, nextOrders]) => {
        if (!active) return
        setProducts(nextProducts)
        setCategories(nextCategories)
        store.setDemoOrders(nextOrders)
      })
      .catch(err => { if (active) setError(err instanceof Error ? err.message : 'Unable to load admin data.') })
      .finally(() => { if (active) setBusy(false) })
    return () => { active = false }
    // Load once per mode transition; store methods are context actions.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store.demoMode])

  const saveProduct = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const body = {
      name: productForm.name.trim(),
      categoryId: productForm.categoryId,
      price: Number(productForm.price),
      description: productForm.description.trim(),
    }
    setError(''); setNotice('')
    try {
      const saved = store.demoMode
        ? { ...body, id: editingProduct || `p-${Date.now()}`, active: products.find(product => product.id === editingProduct)?.active ?? true } as Product
        : await api.saveProduct(body, editingProduct || undefined)
      setProducts(prev => editingProduct ? prev.map(product => product.id === editingProduct ? saved : product) : [saved, ...prev])
      store.setAdminProducts(editingProduct
        ? store.products.map(product => product.id === editingProduct ? saved : product)
        : [saved, ...store.products])
      setNotice(editingProduct ? 'Product updated.' : 'Product added.')
      setEditingProduct(null)
      setProductForm(blankProduct)
      form.reset()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save product.')
    }
  }

  const beginProductEdit = (product: Product) => {
    setEditingProduct(product.id)
    setProductForm({
      name: product.name,
      categoryId: product.categoryId,
      price: String(product.price),
      description: product.description || '',
    })
    setError(''); setNotice('')
  }

  const saveCategory = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const name = categoryName.trim()
    setError(''); setNotice('')
    try {
      const saved = store.demoMode
        ? { id: editingCategory || `cat-${Date.now()}`, name, slug: name.toLowerCase().replace(/\s+/g, '-') }
        : await api.saveCategory(name, editingCategory || undefined)
      setCategories(prev => editingCategory ? prev.map(category => category.id === editingCategory ? saved : category) : [saved, ...prev])
      store.setAdminCategories(editingCategory
        ? store.categories.map(category => category.id === editingCategory ? saved : category)
        : [saved, ...store.categories])
      setNotice(editingCategory ? 'Category updated.' : 'Category added.')
      setEditingCategory(null)
      setCategoryName('')
      form.reset()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save category.')
    }
  }

  const updateStatus = async (id: string, status: string) => {
    setError(''); setNotice('')
    try {
      if (!store.demoMode) await api.updateStatus(id, status)
      store.setDemoOrders(store.orders.map(order => order.id === id ? { ...order, status } : order))
      setNotice('Order status updated.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update order status.')
    }
  }

  return (
    <div className="admin-page">
      <aside className="admin-sidebar">
        <div className="admin-brand"><span>E</span><div><strong>EasyShop</strong><small>Admin console</small></div></div>
        <nav aria-label="Admin sections">
          {(['products', 'categories', 'orders'] as AdminTab[]).map(item =>
            <button key={item} className={tab === item ? 'active' : ''} onClick={() => setTab(item)}>{item[0].toUpperCase() + item.slice(1)}</button>)}
        </nav>
      </aside>
      <main className="admin-main">
        <header className="admin-header"><div><span className="eyebrow">Workspace</span><h1>{tab[0].toUpperCase() + tab.slice(1)}</h1></div><div className="admin-user" aria-label="Admin">A</div></header>
        {store.demoMode && <div className="demo-banner admin-demo-banner">DEMO ADMIN — Changes are local and will not be saved to a backend.</div>}
        {error && <div className="form-error" role="alert">{error}{!store.demoMode && <button type="button" className="button demo-launch" onClick={() => store.enterDemo('admin')}>Launch offline admin preview</button>}</div>}
        {notice && <div className="success-notice" role="status">{notice}</div>}
        {busy ? <div className="loading-grid"><div className="skeleton" /><div className="skeleton" /></div> : tab === 'products' ? (
          <section>
            <form className="admin-form" onSubmit={saveProduct}>
              <h2>{editingProduct ? 'Edit product' : 'Add product'}</h2>
              <label>Name<input name="name" required value={productForm.name} onChange={e => setProductForm({ ...productForm, name: e.target.value })} /></label>
              <label>Category<select name="categoryId" required value={productForm.categoryId} onChange={e => setProductForm({ ...productForm, categoryId: e.target.value })}><option value="">Select</option>{categories.map(category => <option value={category.id} key={category.id}>{category.name}</option>)}</select></label>
              <label>Price<input name="price" type="number" min="0.01" step="0.01" required value={productForm.price} onChange={e => setProductForm({ ...productForm, price: e.target.value })} /></label>
              <label>Description<input name="description" value={productForm.description} onChange={e => setProductForm({ ...productForm, description: e.target.value })} /></label>
              <div className="admin-form-actions"><button className="button primary" disabled={busy}>{editingProduct ? 'Save changes' : 'Add product'}</button>{editingProduct && <button type="button" className="button" onClick={() => { setEditingProduct(null); setProductForm(blankProduct) }}>Cancel</button>}</div>
            </form>
            <div className="admin-table">{products.map(product => <article key={product.id}>
              <div><strong>{product.name}</strong><small>{categories.find(category => category.id === product.categoryId)?.name || 'Category'}</small></div>
              <strong>{formatAmount(product.price)}</strong><span className={product.active === false ? 'pill inactive' : 'pill'}>{product.active === false ? 'Inactive' : 'Active'}</span>
              <button type="button" className="button edit-button" onClick={() => beginProductEdit(product)}>Edit</button>
            </article>)}</div>
          </section>
        ) : tab === 'categories' ? (
          <section>
            <form className="admin-form inline" onSubmit={saveCategory}>
              <h2>{editingCategory ? 'Edit category' : 'Add category'}</h2>
              <label>Category name<input name="name" required value={categoryName} onChange={e => setCategoryName(e.target.value)} /></label>
              <div className="admin-form-actions"><button className="button primary">{editingCategory ? 'Save changes' : 'Add category'}</button>{editingCategory && <button type="button" className="button" onClick={() => { setEditingCategory(null); setCategoryName('') }}>Cancel</button>}</div>
            </form>
            <div className="admin-table">{categories.map(category => <article key={category.id}>
              <div><strong>{category.name}</strong><small>/{category.slug}</small></div><span className="pill">Active</span>
              <button type="button" className="button edit-button" onClick={() => { setEditingCategory(category.id); setCategoryName(category.name); setError(''); setNotice('') }}>Edit</button>
            </article>)}</div>
          </section>
        ) : (
          <section><div className="admin-table orders">{store.orders.map(order => <article key={order.id}>
            <div><strong>#{order.id}</strong><small>{order.recipientName || order.recipient?.name || 'Customer order'}</small></div><strong>{formatAmount(order.total)}</strong>
            <select value={order.status} onChange={e => void updateStatus(order.id, e.target.value)} aria-label={`Status for order ${order.id}`}><option value="pending">pending</option><option value="processing">processing</option><option value="shipped">shipped</option><option value="delivered">delivered</option><option value="cancelled">cancelled</option></select>
          </article>)}</div></section>
        )}
      </main>
    </div>
  )
}
