import { describe, expect, it } from 'vitest'
import { parseAnswer } from './agent-conversations'

describe('parseAnswer', () => {
  it('reads a leading question number', () => {
    expect(parseAnswer('2=New read-only key', 'option')).toEqual({
      question: 2,
      option: 'New read-only key'
    })
    expect(parseAnswer(' 1 = 3 ', 'option')).toEqual({ question: 1, option: '3' })
  })

  it('keeps a value without one whole, later equals signs included', () => {
    expect(parseAnswer('Pull from Stripe', 'option')).toEqual({ option: 'Pull from Stripe' })
    expect(parseAnswer('1=set A=B', 'other')).toEqual({ question: 1, other: 'set A=B' })
    expect(parseAnswer('A=B', 'other')).toEqual({ other: 'A=B' })
  })

  it('refuses an empty value', () => {
    expect(() => parseAnswer('2=', 'option')).toThrow(/needs a value/)
  })
})
