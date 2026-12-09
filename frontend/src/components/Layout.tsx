import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useStore } from '../store'

export function Layout() {
  const { user, cart, wishlist, logout, demoMode, catalogOffline, storeError } = useStore()
  const navigate = useNavigate()
  const signOut = async () => { await logout(); navigate('/') }
  return (
    <div className="app-shell">
      <header className="topbar">
        <NavLink className="brand" to="/" aria-label="EasyShop home"><span className="brand-mark">E</span><span>EasyShop</span></NavLink>
        <nav className="main-nav" aria-label="Main navigation">
          <NavLink to="/">Shop</NavLink>
          {user?.role === 'customer' && <NavLink to="/orders">Orders</NavLink>}
        </nav>
        <div className="top-actions">
          {user?.role === 'customer' && <button className="icon-button" onClick={() => navigate('/wishlist')} aria-label={`Wishlist, ${wishlist.length} items`}><span>♡</span>{wishlist.length > 0 && <b>{wishlist.length}</b>}</button>}
          {user?.role === 'customer' && <button className="icon-button" onClick={() => navigate('/cart')} aria-label={`Cart, ${cart.items.length} items`}><span>Bag</span>{cart.items.length > 0 && <b>{cart.items.reduce((s,i)=>s+i.quantity,0)}</b>}</button>}
          {user?.role === 'admin' && <NavLink className="admin-link" to="/admin">Admin</NavLink>}
          {user ? <button className="avatar" onClick={signOut} title="Sign out" aria-label="Sign out">{user.name.slice(0,1).toUpperCase()}</button> : <NavLink className="button small" to="/login">Sign in</NavLink>}
        </div>
      </header>
      {demoMode && <div className="demo-banner"><strong>DEMO MODE</strong> — changes are local and are not saved to an account.</div>}
      {!demoMode && catalogOffline && <div className="demo-banner"><strong>DEMO CATALOG</strong> — the API is unreachable; preview catalog only. Sign in or choose an explicit demo preview to continue.</div>}
      {storeError && <div className="form-error global-error" role="alert">{storeError}</div>}
      <main><Outlet /></main>
    </div>
  )
}
