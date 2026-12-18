import { describe, expect, it } from 'vitest'
import { projectAgentConversationList } from './agent-conversation-list'

const SID = 'claude_06bbe8be_75e3_4f6e_80ca_efd726669032'

function ps() {
  return {
    worktrees: [
      {
        worktreeId: 'w1',
        displayName: 'common',
        agents: [
          {
            // The shape the server lists: `<tab id>:<leaf id>`.
            paneKey: `structured-agent-session-${SID}:1af41b86-9e91-4450-a06a-02a3058c1942`,
            orcaSessionId: SID,
            agentType: 'claude',
            state: 'done',
            conversationName: 'common',
            lastAssistantMessage: null,
            updatedAt: 1
          }
        ]
      }
    ],
    truncated: false
  } as unknown as Parameters<typeof projectAgentConversationList>[0]
}

describe('projectAgentConversationList', () => {
  it('looks a chat up by its session id, without the pane leaf', () => {
    const asked: string[] = []
    const result = projectAgentConversationList(
      ps(),
      {},
      (id) => (asked.push(id), [{ body: { kind: 'question' } }] as never),
      (id) => (asked.push(id), false)
    )
    expect(new Set(asked)).toEqual(new Set([SID]))
    expect(result.agents[0].promptState).toBe('blocked-on-question')
  })

  it('marks a chat whose saved conversation is gone', () => {
    const result = projectAgentConversationList(ps(), {}, () => undefined, (id) => id === SID)
    expect(result.agents[0].promptState).toBe('conversation-missing')
  })
})
