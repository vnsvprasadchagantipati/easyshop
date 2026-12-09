import { Link } from 'react-router-dom'
import { ProductCard } from '../components/ProductCard'
import { useStore } from '../store'

export function WishlistPage() {
  const { wishlistProducts } = useStore()
  const items = wishlistProducts.map(({ productId, ...product }) => ({ ...product, id: productId }))
  return <div className="dashboard-page"><div className="page-heading"><span className="eyebrow">Saved for later</span><h1>Wishlist</h1></div>{items.length ? <div className="product-grid">{items.map(p=><ProductCard key={p.id} product={p}/>)}</div> : <div className="empty-state large"><div>♡</div><h2>Your wishlist is empty</h2><p>Tap the heart on a product to save it here.</p><Link className="button primary" to="/">Browse products</Link></div>}</div>
}
