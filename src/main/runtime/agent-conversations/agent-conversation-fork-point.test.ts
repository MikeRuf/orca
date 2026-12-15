import { describe, expect, it } from 'vitest'
import type { AgentJournalRenderItem } from '../../../shared/agent-session/journal/agent-session-journal-types'
import { agentCliMessageText } from '../../../shared/agent-conversations/agent-send-contracts'
import { agentForkPoints } from './agent-conversation-fork-point'

let sequence = 0
const row = (
  itemId: string,
  body: AgentJournalRenderItem['body'],
  turn?: string
): AgentJournalRenderItem =>
  ({
    itemId,
    revision: 1,
    body,
    sequence: ++sequence,
    observedAt: sequence,
    ...(turn ? { turnScope: { kind: 'turn', turnItemId: turn } } : {})
  }) as AgentJournalRenderItem

const said = (itemId: string, turn: string, text: string, role = 'assistant') =>
  row(itemId, { kind: 'message', role, blocks: [{ type: 'text', text }] } as never, turn)

const running = (itemId: string) => ({
  itemId,
  observedAt: 1,
  turn: { turnId: itemId, state: 'running' as const }
})

describe('agentForkPoints', () => {
  const items = [
    said('u1', 't1', 'first ask', 'user'),
    said('a1', 't1', 'first reply'),
    said('u2', 't2', 'second ask', 'user'),
    said('a2a', 't2', 'second reply, part one'),
    said('a2b', 't2', 'second reply,\n part two'),
    said('u3', 't3', 'third ask', 'user'),
    said('a3', 't3', 'let me ask you something'),
    row('q3', { kind: 'question' } as never, 't3')
  ]

  it('leaves out the running turn, so the newest point is before its open question', () => {
    expect(agentForkPoints(items, running('t3'))).toEqual([
      { itemId: 'a2b', text: 'second reply, part two' },
      { itemId: 'a1', text: 'first reply' }
    ])
  })

  it('offers the newest turn once it has ended', () => {
    const ended = { ...running('t3'), turn: { turnId: 't3', state: 'interrupted' as const } }
    expect(agentForkPoints(items, ended).map((point) => point.itemId)).toEqual(['a3', 'a2b', 'a1'])
    expect(agentForkPoints(items, null).map((point) => point.itemId)).toEqual(['a3', 'a2b', 'a1'])
  })

  it('stops at a /clear, whose earlier turns the agent no longer holds', () => {
    const cleared = [
      ...items.slice(0, 2),
      row('clear', {
        kind: 'status',
        contextClear: { operationId: 'op', afterFence: 1, clearedAt: 1 }
      } as never),
      ...items.slice(2)
    ]
    expect(agentForkPoints(cleared, running('t3')).map((point) => point.itemId)).toEqual(['a2b'])
  })

  it('has nothing to offer a chat that has not answered yet', () => {
    expect(agentForkPoints(items.slice(0, 1), null)).toEqual([])
    expect(
      agentForkPoints([said('u1', 't1', 'ask', 'user'), said('a1', 't1', 'hm')], running('t1'))
    ).toEqual([])
  })
})

describe('agentCliMessageText', () => {
  it('names the command and the sender ahead of the text', () => {
    expect(agentCliMessageText('send', 'executive', 'Carry on.')).toBe(
      '[Sent with `orca agent send` by executive]\n\nCarry on.'
    )
  })
})
