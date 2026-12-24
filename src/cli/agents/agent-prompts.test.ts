import { describe, expect, it } from 'vitest'
import { pairedAnswers, parseAnswer } from './agent-prompts'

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

describe('pairedAnswers', () => {
  it('pairs each question number with its option', () => {
    expect(pairedAnswers(['1', '2'], ['Pull from Stripe', '1'])).toEqual([
      { question: 1, option: 'Pull from Stripe' },
      { question: 2, option: '1' }
    ])
  })

  it('takes a lone option for the only question', () => {
    expect(pairedAnswers([], ['Tabs'])).toEqual([{ option: 'Tabs' }])
    expect(pairedAnswers([], [])).toEqual([])
  })

  it('refuses unpaired or non-numeric questions', () => {
    expect(() => pairedAnswers(['1'], ['a', 'b'])).toThrow(/same order/)
    expect(() => pairedAnswers(['first'], ['a'])).toThrow(/question number/)
  })
})
