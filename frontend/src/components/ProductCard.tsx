import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Product } from '../types'
import { useStore } from '../store'
import { formatAmount } from '../format'

export function ProductCard({ product }: { product: Product }) {
  const { cart, wishlist, setCart, toggleWishlist, user } = useStore()
  const navigate = useNavigate()
  const [error,setError] = useState('')
  const quantity = cart.items.find(i => i.productId === product.id)?.quantity || 0
  const wished = wishlist.includes(product.id)
  return (
    <article className="product-card">
      <div className="product-image-wrap">
        {product.image ? <img src={product.image} alt="" /> : <div className="product-placeholder" />}
        <button className={`wish-button ${wished ? 'active' : ''}`} onClick={() => {
          if (!user) { navigate('/login'); return }
          void toggleWishlist(product.id).catch(err => setError(err instanceof Error ? err.message : 'Unable to update wishlist.'))
        }} aria-label={wished ? `Remove ${product.name} from wishlist` : `Add ${product.name} to wishlist`}>{wished ? '♥' : '♡'}</button>
      </div>
      <div className="product-info">
        <h3>{product.name}</h3>
        <p>{product.description}</p>
        <div className="product-bottom">
          <strong>{formatAmount(product.price)}</strong>
          {quantity ? (
            <div className="stepper" aria-label={`Quantity for ${product.name}`}><button onClick={() => void setCart(product.id, Math.max(1, quantity - 1)).catch(err => setError(err instanceof Error ? err.message : 'Unable to update cart.'))} aria-label="Decrease quantity">−</button><span>{quantity}</span><button onClick={() => void setCart(product.id, quantity + 1).catch(err => setError(err instanceof Error ? err.message : 'Unable to update cart.'))} aria-label="Increase quantity">+</button></div>
          ) : <button className="add-button" onClick={() => user ? void setCart(product.id, 1).catch(err => setError(err instanceof Error ? err.message : 'Unable to update cart.')) : navigate('/login')}>{user ? 'Add to bag' : 'Sign in to add'}</button>}
        </div>
        {error && <div className="form-error product-error" role="alert">{error}</div>}
      </div>
    </article>
  )
}
