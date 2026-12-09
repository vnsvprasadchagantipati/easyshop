import { describe, expect, it } from 'vitest'
import { buildProductQuery } from '../catalogQuery'

describe('catalog API query parameters', () => {
  it('encodes search, category, and ascending price sort together', () => {
    expect(buildProductQuery('linen bag', 'cat-fashion', 'asc'))
      .toBe('?q=linen+bag&categoryId=cat-fashion&sort=price_asc')
  })
  it('maps descending price sort and omits empty filters', () => {
    expect(buildProductQuery('', '', 'desc')).toBe('?sort=price_desc')
    expect(buildProductQuery('  ', '', '')).toBe('')
  })
})
