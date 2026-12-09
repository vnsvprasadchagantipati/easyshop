export type Role = 'customer' | 'admin'
export interface User { id: string; name: string; email: string; phone: string; role: Role }
export interface Category { id: string; name: string; slug: string }
export interface Product {
  id: string
  categoryId: string
  name: string
  description?: string
  price: number
  image?: string
  active?: boolean
}
export interface CartItem { productId: string; name: string; price: number; quantity: number; lineTotal: number; isAvailable?: boolean }
export interface Cart { items: CartItem[]; total: number }
export interface Recipient { name: string; phone: string; state: string; postalCode: string }
export interface OrderSummary {
  id: string
  status: 'pending' | 'processing' | 'shipped' | 'delivered' | 'cancelled' | string
  createdAt: string
  updatedAt?: string
  recipientName?: string
  recipient?: Recipient
  total: number
}
export interface Order extends OrderSummary {
  recipient: Recipient
  items: CartItem[]
}
export interface WishlistProduct {
  productId: string
  name: string
  categoryId: string
  price: number
}
export type NewProduct = Pick<Product, 'name' | 'categoryId' | 'price'> & Pick<Product, 'description'>
