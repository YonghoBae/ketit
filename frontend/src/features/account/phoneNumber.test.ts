import { describe, expect, it } from 'vitest'
import { normalizePhoneNumber } from './phoneNumber'

describe('normalizePhoneNumber', () => {
  it('keeps a domestic number as digits only', () => {
    expect(normalizePhoneNumber('010-1234-5678')).toBe('01012345678')
    expect(normalizePhoneNumber('01012345678')).toBe('01012345678')
  })

  it('turns the +82 country code autofill writes back into a leading 0', () => {
    expect(normalizePhoneNumber('+82 10-1234-5678')).toBe('01012345678')
    expect(normalizePhoneNumber('+821012345678')).toBe('01012345678')
    expect(normalizePhoneNumber('82 10 1234 5678')).toBe('01012345678')
  })

  it('does not double the 0 when it was kept after the country code', () => {
    expect(normalizePhoneNumber('+82 (0)10-1234-5678')).toBe('01012345678')
    expect(normalizePhoneNumber('+82 010-1234-5678')).toBe('01012345678')
  })

  it('leaves other numbers for the 010 rule to reject', () => {
    expect(normalizePhoneNumber('011-123-4567')).toBe('0111234567')
    expect(normalizePhoneNumber('+1 415 555 0100')).toBe('14155550100')
  })
})
