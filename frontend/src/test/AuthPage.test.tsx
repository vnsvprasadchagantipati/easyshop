import { describe, expect, it } from 'vitest'
import { passwordValid } from '../passwordValidation'

describe('registration password validation', () => {
  it('rejects passwords missing required character groups', () => {
    expect(passwordValid('password')).toBe(false)
    expect(passwordValid('PASSWORD1')).toBe(false)
    expect(passwordValid('Pass1')).toBe(false)
  })
  it('accepts an 8-character mixed-case password with a number', () => {
    expect(passwordValid('EasyShop1')).toBe(true)
  })
})
