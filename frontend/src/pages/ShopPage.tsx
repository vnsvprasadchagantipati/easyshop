import { useEffect, useMemo, useState } from 'react'
import { ProductCard } from '../components/ProductCard'
import { useStore } from '../store'
import { buildProductQuery } from '../catalogQuery'

export function ShopPage() {
  const { categories, products, refreshCatalog } = useStore()
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('')
  const [sort, setSort] = useState('')
  const [loading, setLoading] = useState(true)
  const [error,setError] = useState('')
  useEffect(() => {
    let active = true
    const timer = window.setTimeout(() => {
      setLoading(true)
      setError('')
      refreshCatalog(buildProductQuery(q, category, sort))
        .catch(err => { if (active) setError(err instanceof Error ? err.message : 'Unable to load products.') })
        .finally(() => { if (active) setLoading(false) })
    }, q || category || sort ? 250 : 0)
    return () => { active = false; window.clearTimeout(timer) }
  // refreshCatalog is a stable store operation; filters drive each query.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, category, sort])
  const visible = useMemo(() => {
    let result = products.filter(p => (!q || p.name.toLowerCase().includes(q.toLowerCase())) && (!category || p.categoryId === category))
    if (sort === 'asc') result = [...result].sort((a,b)=>a.price-b.price)
    if (sort === 'desc') result = [...result].sort((a,b)=>b.price-a.price)
    return result
  }, [products,q,category,sort])
  return (
    <div className="shop-page">
      <section className="hero">
        <div><span className="eyebrow">The everyday edit</span><h1>Good design.<br/><em>Better days.</em></h1><p>Thoughtful essentials chosen for comfort, style, and a little everyday joy.</p><a className="button primary" href="#catalog">Explore collection</a></div>
        <div className="hero-image" role="img" aria-label="Modern curated interior"><div className="hero-badge"><strong>New season</strong><span>Fresh finds, just in</span></div></div>
      </section>
      <section className="catalog" id="catalog">
        <div className="catalog-heading"><div><span className="eyebrow">Curated for you</span><h2>Discover the collection</h2><p className="catalog-units">Prices shown in catalog units.</p></div><span className="result-count">{visible.length} products</span></div>
        <div className="filters">
          <label className="search-box"><span>⌕</span><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search products" aria-label="Search products" /></label>
          <select value={category} onChange={e=>setCategory(e.target.value)} aria-label="Filter by category"><option value="">All categories</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <select value={sort} onChange={e=>setSort(e.target.value)} aria-label="Sort by price"><option value="">Recommended</option><option value="asc">Price: Low to high</option><option value="desc">Price: High to low</option></select>
        </div>
        {error && <div className="form-error" role="alert">{error}</div>}
        {loading ? <div className="loading-grid">{[1,2,3,4].map(n=><div className="skeleton" key={n}/>)}</div> : visible.length ? <div className="product-grid">{visible.map(p=><ProductCard key={p.id} product={p}/>)}</div> : <div className="empty-state"><div>⌕</div><h3>No products found</h3><p>Try another search or category.</p><button className="button" onClick={()=>{setQ('');setCategory('')}}>Clear filters</button></div>}
      </section>
    </div>
  )
}
