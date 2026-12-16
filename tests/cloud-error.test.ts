import {describe, expect, it} from 'vitest'
import {errorText} from '../src/lib/errors'

describe('errorText', () => {
  it('reads Supabase error objects instead of printing [object Object]', () => {
    expect(errorText({message: 'JWT expired', code: 'PGRST301'})).toBe('JWT expired')
    expect(errorText({message: 'a', details: 'b', hint: 'c'})).toBe('a · b · c')
  })
  it('explains a rejected record kind as a missing database update', () => {
    const e = {code: '23514', message: 'new row for relation "observatory_records" violates check constraint "observatory_records_kind_check"'}
    expect(errorText(e)).toMatch(/one-time update/)
  })
  it('handles Errors, strings and odd values', () => {
    expect(errorText(new Error('offline'))).toBe('offline')
    expect(errorText('plain')).toBe('plain')
    expect(errorText({x: 1})).toBe('{"x":1}')
  })
})
