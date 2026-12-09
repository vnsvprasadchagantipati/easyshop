import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api } from '../api'
import { formatAmount } from '../format'
import { useStore } from '../store'
import type { Order } from '../types'

export function OrdersPage() {
  const { orders, refreshOrders, demoMode } = useStore()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    refreshOrders()
      .catch(err => { if (active) setError(err instanceof Error ? err.message : 'Unable to load orders.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
    // Load summaries on entry; refreshOrders is a context operation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return <div className="dashboard-page"><div className="page-heading"><span className="eyebrow">Your purchases</span><h1>Order history</h1></div>
    <p className="catalog-units">Order amounts are shown in catalog units; no currency was provided by the API.</p>
    {error && <div className="form-error" role="alert">{error}</div>}
    {loading ? <div className="skeleton wide-skeleton"/> : orders.length ? <div className="order-list">{orders.map(order=><article className="order-card" key={order.id}>
      <div><span className="order-id">#{order.id}</span><p>{new Date(order.createdAt).toLocaleDateString()}</p></div>
      <div className="order-items"><span>{order.recipientName || order.recipient?.name || 'Order details'}</span><span>Open order to view items and delivery details</span></div>
      <strong>{formatAmount(order.total)}</strong><span className={`status status-${order.status}`}>{order.status}</span>
      <button className="button" onClick={()=>navigate(`/orders/${order.id}`)}>Track</button>
    </article>)}</div> : !error ? <div className="empty-state"><h2>No orders yet</h2><p>When you place an order, it will appear here.</p></div> : null}
    {demoMode && <p className="demo-note">Demo order data is local and is not saved.</p>}
  </div>
}

export function OrderDetailPage({ confirmed = false }: { confirmed?: boolean }) {
  const { id } = useParams()
  const { orders, demoMode } = useStore()
  const [order, setOrder] = useState<Order | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    if (confirmed) {
      const current = orders[0] as Order | undefined
      if (current?.recipient && current.items) setOrder(current)
      else setError('Order details are not available.')
      setLoading(false)
      return () => { active = false }
    }
    if (!id) { setError('Order not found.'); setLoading(false); return }
    if (demoMode) {
      const current = orders.find(item => item.id === id) as Order | undefined
      if (current?.recipient && current.items) setOrder(current)
      else setError('Order not found.')
      setLoading(false)
      return () => { active = false }
    }
    setLoading(true); setError('')
    api.order(id)
      .then(detail => { if (active) setOrder(detail) })
      .catch(err => { if (active) setError(err instanceof Error ? err.message : 'Unable to load order details.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
    // Order lookup is keyed by route id; the orders collection may refresh independently.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, confirmed, demoMode])

  if (loading) return <div className="dashboard-page"><div className="skeleton wide-skeleton"/></div>
  if (error || !order) return <div className="dashboard-page"><div className="empty-state"><h2>{error || 'Order not found'}</h2></div></div>
  const steps = ['pending','processing','shipped','delivered']
  const current = Math.max(0, steps.indexOf(order.status))
  return <div className="dashboard-page tracking-page">
    {confirmed&&<div className="success-mark">✓</div>}
    <span className="eyebrow">{confirmed?'Order placed':'Tracking'}</span><h1>{confirmed?'Thank you!':'Order '+order.id}</h1>
    <p className="muted">Status updates appear here after an admin changes the order.</p>
    <div className="tracking-card">
      <div className="tracking-head"><strong>#{order.id}</strong><span className={`status status-${order.status}`}>{order.status}</span></div>
      <div className="timeline">{steps.map((step,i)=><div className={i<=current?'timeline-step active':'timeline-step'} key={step}><b>{i<=current?'✓':''}</b><span>{step}</span></div>)}</div>
      {order.status === 'cancelled' && <p className="form-error">This order was cancelled.</p>}
      <div className="recipient-summary"><h3>Delivery recipient</h3><p>{order.recipient.name}<br/>{order.recipient.phone}<br/>{order.recipient.state}, {order.recipient.postalCode}</p></div>
      <div className="order-detail-lines"><h3>Items</h3>{order.items.map((item,index)=><p key={`${item.productId}-${index}`}>{item.name} × {item.quantity} <strong>{formatAmount(item.lineTotal)}</strong></p>)}</div>
      <div className="summary-total"><span>Total (catalog units)</span><strong>{formatAmount(order.total)}</strong></div>
    </div>
  </div>
}
