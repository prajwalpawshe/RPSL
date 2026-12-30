import { describe, expect, it } from 'vitest'
import { toE164, verifiedPhoneOf } from './phone.js'

describe('toE164', () => {
  it('adds +91 to Indian numbers', () => {
    for (const value of ['98765 43210', '098765-43210', '919876543210', '+91 98765 43210']) expect(toE164(value)).toBe('+919876543210')
  })
  it('keeps other country codes', () => expect(toE164('+65 9123 4567')).toBe('+6591234567'))
  it('rejects unusable numbers', () => {
    for (const value of ['', null, '12345', 'abcdefghij']) expect(toE164(value)).toBe('')
  })
})

describe('verifiedPhoneOf', () => {
  it('returns the number only once it is confirmed', () => {
    expect(verifiedPhoneOf({ phone: '919876543210' })).toBe('')
    expect(verifiedPhoneOf({ phone: '919876543210', phone_confirmed_at: '2026-01-01' })).toBe('+919876543210')
  })
})
