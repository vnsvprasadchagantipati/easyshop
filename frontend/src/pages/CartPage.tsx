import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useStore } from '../store'
import type { Recipient } from '../types'
import { formatAmount } from '../format'

export function CartPage() {
  const { cart, setCart, removeCart, user, createOrder } = useStore()
  const navigate = useNavigate()
  const [checkout, setCheckout] = useState(false)
  const [busy, setBusy] = useState(false)
  const [recipient, setRecipient] = useState<Recipient>({ name: '', phone: '', state: '', postalCode: '' })
  const [error, setError] = useState('')
  const [cartError, setCartError] = useState('')
  const safely = async (action: () => Promise<void>) => {
    setCartError('')
    try { await action() }
    catch (err) { setCartError(err instanceof Error ? err.message : 'Unable to update your cart.') }
  }
  if (!cart.items.length) return <div className="dashboard-page"><div className="empty-state large"><div>Bag</div><h2>Your bag is empty</h2><p>Start with something you'll love.</p><Link className="button primary" to="/">Explore products</Link></div></div>
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setError('')
    if (!recipient.name.trim() || !recipient.phone.trim() || !recipient.state.trim() || !recipient.postalCode.trim()) { setError('Please complete all recipient fields.'); return }
    setBusy(true)
    try { await createOrder(recipient); navigate('/order-confirmed') } catch (err) { setError(err instanceof Error ? err.message : 'Unable to place the order.') }
    finally { setBusy(false) }
  }
  return (
    <div className="dashboard-page cart-layout">
      <section className="cart-panel">
        <div className="page-heading"><span className="eyebrow">Your selection</span><h1>Shopping bag</h1></div>
        {cartError && <div className="form-error" role="alert">{cartError}</div>}
        <div className="cart-items">{cart.items.map(item=><article className="cart-item" key={item.productId}><div className="cart-thumb">ES</div><div className="cart-item-copy"><h3>{item.name}</h3><strong>{formatAmount(item.price)}</strong>{item.isAvailable === false && <small className="unavailable">Unavailable — checkout is disabled for this item.</small>}</div><div className="stepper"><button onClick={()=>void safely(async()=>{await setCart(item.productId, Math.max(1,item.quantity-1))})}>−</button><span>{item.quantity}</span><button onClick={()=>void safely(async()=>{await setCart(item.productId,item.quantity+1)})}>+</button></div><button className="remove-button" onClick={()=>void safely(()=>removeCart(item.productId))}>Remove</button></article>)}</div>
      </section>
      <aside className="order-summary">
        <h2>Order summary</h2><p className="catalog-units">Amounts in catalog units; currency is not specified.</p><div className="summary-row"><span>Subtotal</span><strong>{formatAmount(cart.total)}</strong></div><div className="summary-total"><span>Total</span><strong>{formatAmount(cart.total)}</strong></div>
        {!user ? <Link className="button primary wide" to="/login">Sign in to checkout</Link> : !checkout ? <><button className="button primary wide" disabled={cart.items.some(item=>item.isAvailable===false)} onClick={()=>setCheckout(true)}>Continue to checkout</button>{cart.items.some(item=>item.isAvailable===false)&&<p className="form-error">Remove unavailable products before checkout.</p>}</> : <form className="recipient-form" onSubmit={submit}><h3>Recipient</h3><label>Name<input required value={recipient.name} onChange={e=>setRecipient({...recipient,name:e.target.value})}/></label><label>Phone number<input required type="tel" value={recipient.phone} onChange={e=>setRecipient({...recipient,phone:e.target.value})}/></label><label>State<input required value={recipient.state} onChange={e=>setRecipient({...recipient,state:e.target.value})}/></label><label>PIN/postal code<input required value={recipient.postalCode} onChange={e=>setRecipient({...recipient,postalCode:e.target.value})}/></label>{error&&<div className="form-error" role="alert">{error}</div>}<button className="button primary wide" disabled={busy}>{busy?'Placing order…':'Place order'}</button></form>}
      </aside>
    </div>
  )
}
