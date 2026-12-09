export function buildProductQuery(q: string, categoryId: string, priceSort: string) {
  const query = new URLSearchParams()
  if (q.trim()) query.set('q', q.trim())
  if (categoryId) query.set('categoryId', categoryId)
  if (priceSort) query.set('sort', priceSort === 'asc' ? 'price_asc' : 'price_desc')
  return query.size ? `?${query.toString()}` : ''
}
