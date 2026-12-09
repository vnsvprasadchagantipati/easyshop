import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { StoreProvider, useStore } from './store'
import { ShopPage } from './pages/ShopPage'
import { AuthPage } from './pages/AuthPage'
import { CartPage } from './pages/CartPage'
import { WishlistPage } from './pages/WishlistPage'
import { OrdersPage, OrderDetailPage } from './pages/OrdersPage'
import { AdminPage } from './pages/AdminPage'

function Protected({ role, children }: { role?: 'customer'|'admin'; children: JSX.Element }) {
  const { user, loading } = useStore()
  if (loading) return <div className="route-loading">Loading…</div>
  if (!user) return <Navigate to="/login" replace />
  if (role && user.role !== role) return <Navigate to="/" replace />
  return children
}

export function AppRoutes() {
  return <Routes>
    <Route element={<Layout/>}>
      <Route index element={<ShopPage/>}/>
      <Route path="login" element={<AuthPage/>}/>
      <Route path="register" element={<AuthPage mode="register"/>}/>
      <Route path="cart" element={<Protected role="customer"><CartPage/></Protected>}/>
      <Route path="wishlist" element={<Protected role="customer"><WishlistPage/></Protected>}/>
      <Route path="orders" element={<Protected role="customer"><OrdersPage/></Protected>}/>
      <Route path="orders/:id" element={<Protected role="customer"><OrderDetailPage/></Protected>}/>
      <Route path="order-confirmed" element={<Protected role="customer"><OrderDetailPage confirmed/></Protected>}/>
      <Route path="admin" element={<Protected role="admin"><AdminPage/></Protected>}/>
      <Route path="*" element={<Navigate to="/" replace/>}/>
    </Route>
  </Routes>
}

export default function App() {
  return <BrowserRouter><StoreProvider><AppRoutes/></StoreProvider></BrowserRouter>
}
