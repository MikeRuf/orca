import { describe, expect, it } from 'vitest'
import { planClaudeSwitchAll } from './claude-switch-all'

const repos = [
  { id: 'r1', claudeAccountId: 'a' },
  { id: 'r2', claudeAccountId: 'c' },
  { id: 'r3', claudeAccountId: 'b' },
  { id: 'r4' }
]
const chatAccountIds = { s1: 'a', s2: 'c', s3: 'b' }

describe('planClaudeSwitchAll', () => {
  it('moves the selection and every project and chat on another account', () => {
    expect(planClaudeSwitchAll({ to: 'b', selectedId: 'a', repos, chatAccountIds })).toEqual({
      select: true,
      repoIds: ['r1', 'r2'],
      sessionIds: ['s1', 's2']
    })
  })

  it('moves only what is on the from account', () => {
    expect(
      planClaudeSwitchAll({ to: 'b', from: 'a', selectedId: 'c', repos, chatAccountIds })
    ).toEqual({ select: false, repoIds: ['r1'], sessionIds: ['s1'] })
  })

  it('treats a missing selection as the system login', () => {
    expect(
      planClaudeSwitchAll({ to: 'b', from: 'system', selectedId: null, repos, chatAccountIds })
        .select
    ).toBe(true)
  })

  it('leaves a selection already on the target alone', () => {
    expect(
      planClaudeSwitchAll({ to: 'b', selectedId: 'b', repos: [], chatAccountIds: {} })
    ).toEqual({ select: false, repoIds: [], sessionIds: [] })
  })
})
