import { describe, expect, it } from 'vitest'
import { isValidAgentSessionQuestionAnswers } from '../../../shared/agent-session/requests/prompts/agent-session-question-answer'
import { AGENT_CONVERSATION_REFUSAL_CODES as CODES } from '../../../shared/agent-conversations/agent-conversation-contracts'
import {
  agentPromptCliResolver,
  agentPromptCliResolverName
} from '../../../shared/agent-conversations/agent-prompt-contracts'
import type { AgentJournalQuestion } from '../../../shared/agent-session/journal/agent-session-journal-types'
import { questionAnswers } from './agent-conversation-prompt-answers'
import { agentPromptState } from './agent-conversation-prompt-views'

const question = (
  id: string,
  labels: string[],
  extra: Partial<AgentJournalQuestion> = {}
): AgentJournalQuestion => ({
  id,
  question: `Question ${id}?`,
  multiSelect: false,
  options: labels.map((label, index) => ({ id: `${id}-o${index}`, label })),
  ...extra
})

const refusal = (run: () => unknown): string | undefined => {
  try {
    run()
  } catch (error) {
    return (error as { code?: string }).code
  }
  return undefined
}

describe('agentPromptState', () => {
  const prompt = (kind: 'question' | 'approval') => [{ body: { kind } as never }]

  it('names the first open prompt of a chat, whatever its row says', () => {
    expect(agentPromptState('working', prompt('question'))).toBe('blocked-on-question')
    expect(agentPromptState('done', prompt('approval'))).toBe('blocked-on-permission')
  })

  it('calls a chat with no open prompt working or idle', () => {
    expect(agentPromptState('working', [])).toBe('working')
    expect(agentPromptState('waiting', [])).toBe('idle')
    expect(agentPromptState('blocked', [])).toBe('idle')
    expect(agentPromptState('done', [])).toBe('idle')
  })

  it("reads a terminal agent's hook state when Orca holds no prompts for it", () => {
    expect(agentPromptState('waiting', undefined)).toBe('blocked-on-question')
    expect(agentPromptState('blocked', undefined)).toBe('blocked-on-permission')
    expect(agentPromptState('done', undefined)).toBe('idle')
  })
})

describe('questionAnswers', () => {
  const two = [
    question('a', ['Pull from Stripe (Recommended)', 'Enter by hand']),
    question('b', ['New read-only key', 'Reuse the live key'])
  ]

  it('builds answers the chat accepts', () => {
    const answers = questionAnswers(two, [
      { question: 2, option: '2' },
      { question: 1, option: '1' }
    ])
    expect(isValidAgentSessionQuestionAnswers(two, answers)).toBe(true)
  })

  it('picks by label, by label without the recommended tag, and by number', () => {
    expect(
      questionAnswers(two, [
        { question: 1, option: 'pull from stripe' },
        { question: 2, option: '1' }
      ])
    ).toEqual([
      { questionId: 'a', optionIds: ['a-o0'] },
      { questionId: 'b', optionIds: ['b-o0'] }
    ])
  })

  it('prefers a label that is itself a number over that position', () => {
    const numbered = [question('n', ['2', '1'])]
    expect(questionAnswers(numbered, [{ option: '1' }])).toEqual([
      { questionId: 'n', optionIds: ['n-o1'] }
    ])
  })

  it('needs the question number when the dialog asks several', () => {
    expect(refusal(() => questionAnswers(two, [{ option: 'Enter by hand' }]))).toBe(
      CODES.invalidAnswer
    )
  })

  it('refuses an unknown option, an unknown question and an unanswered question', () => {
    expect(refusal(() => questionAnswers(two, [{ question: 1, option: 'Nope' }]))).toBe(
      CODES.invalidAnswer
    )
    expect(refusal(() => questionAnswers(two, [{ question: 3, option: '1' }]))).toBe(
      CODES.invalidAnswer
    )
    expect(refusal(() => questionAnswers(two, [{ question: 1, option: '1' }]))).toBe(
      CODES.invalidAnswer
    )
  })

  it('leaves an optional question out when it has no answer', () => {
    const optional = [two[0], question('c', ['x'], { skippable: true })]
    expect(questionAnswers(optional, [{ question: 1, option: '2' }])).toEqual([
      { questionId: 'a', optionIds: ['a-o1'] },
      { questionId: 'c', optionIds: [] }
    ])
    expect(refusal(() => questionAnswers([optional[1]], []))).toBe(CODES.invalidAnswer)
  })

  it('takes several picks only for a multi-select question', () => {
    const multi = [question('m', ['x', 'y', 'z'], { multiSelect: true })]
    expect(questionAnswers(multi, [{ option: 'x' }, { option: '3' }, { option: 'x' }])).toEqual([
      { questionId: 'm', optionIds: ['m-o0', 'm-o2'] }
    ])
    expect(
      refusal(() =>
        questionAnswers([question('s', ['x', 'y'])], [{ option: 'x' }, { option: 'y' }])
      )
    ).toBe(CODES.invalidAnswer)
  })

  it('takes typed text only where the question allows it', () => {
    const open = [question('t', ['x'], { freeTextQuestionId: 't-text' })]
    expect(questionAnswers(open, [{ other: 'my own' }])).toEqual([
      { questionId: 't', optionIds: [], other: 'my own' }
    ])
    expect(refusal(() => questionAnswers([question('s', ['x'])], [{ other: 'my own' }]))).toBe(
      CODES.invalidAnswer
    )
  })
})

describe('agentPromptCliResolver', () => {
  it('carries the given name through the journal resolver, colons and all', () => {
    const resolvedBy = agentPromptCliResolver('paired:device-1', 'exec: Mike/2')
    expect(agentPromptCliResolverName(resolvedBy)).toBe('exec: Mike/2')
  })

  it('names nobody for a device or desktop resolver', () => {
    expect(agentPromptCliResolverName('desktop-renderer')).toBeNull()
    expect(agentPromptCliResolverName(undefined)).toBeNull()
  })
})
