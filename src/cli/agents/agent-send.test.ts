import { describe, expect, it } from 'vitest'
import { formatAgentFork } from './agent-send'

const fork = {
  orcaSessionId: 'new-id',
  forkedFrom: 'old-id',
  forkedBy: 'executive',
  name: 'stand-in',
  tabId: 'tab-1',
  focused: false,
  throughItemId: 'a2',
  turnsBack: 0,
  cutAfter: 'Done with the import.'
}

describe('formatAgentFork', () => {
  it('says where the copy ends and that an unprompted fork waits', () => {
    const text = formatAgentFork(fork)
    expect(text).toContain('New chat: new-id (stand-in), in a tab beside the original')
    expect(text).toContain('its newest finished turn, which ends: Done with the import.')
    expect(text).toContain('It waits at rest.')
  })

  it('reports an earlier cut and what became of the prompt', () => {
    const text = formatAgentFork({ ...fork, turnsBack: 2, prompt: 'sent', focused: true })
    expect(text).toContain('the finished turn 2 back')
    expect(text).toContain('Prompt sent.')
    expect(text).toContain(', focused')
  })
})
