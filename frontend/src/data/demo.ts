import type { Category, Order, Product } from '../types'

export const demoCategories: Category[] = [
  { id: 'cat-fashion', name: 'Fashion', slug: 'fashion' },
  { id: 'cat-electronics', name: 'Electronics', slug: 'electronics' },
  { id: 'cat-home', name: 'Home & Living', slug: 'home-living' },
  { id: 'cat-beauty', name: 'Beauty', slug: 'beauty' },
]

export const demoProducts: Product[] = [
  { id: 'p1', categoryId: 'cat-fashion', name: 'Cloud Knit Sneakers', description: 'Lightweight everyday trainers', price: 89, active: true, image: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=800&q=80' },
  { id: 'p2', categoryId: 'cat-electronics', name: 'Aura Wireless Headphones', description: 'Immersive sound with 40-hour battery', price: 149, active: true, image: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=80' },
  { id: 'p3', categoryId: 'cat-home', name: 'Stoneware Vase', description: 'Hand-finished ceramic accent', price: 42, active: true, image: 'https://images.unsplash.com/photo-1612196808214-b8e1d6145a8c?auto=format&fit=crop&w=800&q=80' },
  { id: 'p4', categoryId: 'cat-beauty', name: 'Daily Glow Skincare Set', description: 'Three gentle steps for radiant skin', price: 64, active: true, image: 'https://images.unsplash.com/photo-1556228578-8c89e6adf883?auto=format&fit=crop&w=800&q=80' },
  { id: 'p5', categoryId: 'cat-fashion', name: 'Linen Weekend Tote', description: 'Roomy, relaxed carry-all', price: 58, active: true, image: 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=800&q=80' },
  { id: 'p6', categoryId: 'cat-electronics', name: 'Pocket Speaker', description: 'Compact speaker for every space', price: 76, active: true, image: 'https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?auto=format&fit=crop&w=800&q=80' },
]

export const demoOrders: Order[] = [
  { id: 'ES-1048', status: 'shipped', createdAt: '2026-12-07T10:30:00Z', recipient: { name: 'Alex Morgan', phone: '+1 555 0100', state: 'California', postalCode: '90210' }, items: [{ productId: 'p2', name: 'Aura Wireless Headphones', price: 149, quantity: 1, lineTotal: 149 }], total: 149 },
]
