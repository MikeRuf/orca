import { defineMethod } from '../../core'
import {
  AgentAnswerPromptParams,
  AgentCloseParams,
  AgentDismissPromptParams,
  AgentForkParams,
  AgentListParams,
  AgentPromptsParams,
  AgentReadParams,
  AgentSendParams,
  AgentShowParams
} from '../../../../../shared/rpc-contract/agent-conversation-params'
import type {
  AgentListResult,
  AgentReadResult,
  AgentShowResult
} from '../../../../../shared/agent-conversations/agent-conversation-contracts'
import {
  agentConversationPlaces,
  agentRowChatSessionId,
  projectAgentConversationList,
  type AgentOpenPromptReader
} from '../../../agent-conversations/agent-conversation-list'
import { resolveAgentConversation } from '../../../agent-conversations/agent-conversation-address'
import { readChatUsageLimits } from '../../../agent-conversations/agent-conversation-usage-limit'
import { readAgentConversation } from '../../../agent-conversations/agent-conversation-read'
import {
  answerAgentPrompt,
  dismissAgentPrompt,
  readAgentPrompts
} from '../../../agent-conversations/agent-conversation-prompts'
import type {
  AgentAnswerPromptResult,
  AgentDismissPromptResult,
  AgentPromptsResult
} from '../../../../../shared/agent-conversations/agent-prompt-contracts'
import { sendAgentMessage } from '../../../agent-conversations/agent-conversation-send'
import { closeAgentChat } from '../../../agent-conversations/agent-conversation-close'
import { forkAgentChat } from '../../../agent-conversations/agent-conversation-fork'
import type {
  AgentCloseResult,
  AgentForkResult,
  AgentSendResult
} from '../../../../../shared/agent-conversations/agent-send-contracts'
import { getStructuredAgentSessionHost } from '../../../../native-chat/agent-session-wire/host/structured-agent-session-registry'
import {
  conversationRecordReader,
  readAgentSessionRecordStore,
  resolveLineageRunningSession
} from '../../../orchestration/addressing/session-lineage/structured-session-lineage'
import { claudeConversationPresence } from '../../../../claude/transcripts/claude-conversation-presence'

/** The open prompts of a chat's last status publish. The published snapshot carries them as an
 *  array although its type names the observed work's method (external conversations read it as
 *  an array too); calling it threw and failed the whole list. Either shape is read. */
function publishedPrompts(work: unknown): ReturnType<AgentOpenPromptReader> {
  const prompts = (work as { actionablePrompts?: unknown } | undefined)?.actionablePrompts
  const value = typeof prompts === 'function' ? (prompts as () => unknown).call(work) : prompts
  return Array.isArray(value) ? (value as ReturnType<AgentOpenPromptReader>) : undefined
}

// Listing reads every workspace's open agents, so no workspace page may hide one.
const AGENT_LIST_WORKTREE_LIMIT = 10_000

/** `orca agent list/show/read/prompts`: agents by their Orca session ID, chats and terminals alike;
 *  none of those sends to, starts or wakes an agent. `answer` and `dismiss` settle a chat's open
 *  question dialog for the person it waits on, under the caller's verified name. `send` relays a
 *  message as the person's, which starts a turn; `fork` copies a chat into a new tab; `close`
 *  closes another chat's tab. */
export const AGENT_CONVERSATION_METHODS = [
  defineMethod({
    name: 'agent.list',
    permission: 'workspace',
    params: AgentListParams,
    handler: async (params, { runtime }): Promise<AgentListResult> => {
      const ps = await runtime.getWorktreePs(
        AGENT_LIST_WORKTREE_LIMIT,
        true,
        false,
        params.worktreeId
      )
      // As the address resolver does: the host's store, else the store opened directly, so a
      // host that has not registered yet still gets lost conversations marked.
      const store =
        readAgentSessionRecordStore() ??
        (await runtime
          .openAgentSessionRecordStore()
          .then(conversationRecordReader)
          .catch(() => null))
      const limits = await readChatUsageLimits(
        getStructuredAgentSessionHost(),
        ps.worktrees
          .flatMap(({ agents }) => agents.map((row) => agentRowChatSessionId(row.paneKey)))
          .map((sessionId) => (sessionId === null ? null : store?.getRecord(sessionId)))
      )
      return projectAgentConversationList(
        ps,
        params,
        // The last status publish, never a journal read per row.
        (sessionId) => publishedPrompts(getStructuredAgentSessionHost()?.publishedWork(sessionId)),
        (sessionId) => {
          const record = store?.getRecord(sessionId)
          return record ? claudeConversationPresence(record) === 'missing' : false
        },
        (sessionId) => limits.get(sessionId)
      )
    }
  }),
  defineMethod({
    name: 'agent.show',
    permission: 'workspace',
    params: AgentShowParams,
    handler: async (params, { runtime }): Promise<AgentShowResult> => {
      const resolved = await resolveAgentConversation(runtime, params.id)
      const running =
        resolved.kind === 'chat'
          ? resolveLineageRunningSession(resolved.store, resolved.record.sessionId)
          : null
      const limits = await readChatUsageLimits(getStructuredAgentSessionHost(), [
        resolved.kind === 'chat' && running?.kind === 'here'
          ? resolved.store.getRecord(running.sessionId)
          : null
      ])
      return {
        orcaSessionId: resolved.orcaSessionId,
        kind: resolved.kind,
        places: await agentConversationPlaces(runtime, resolved, (id) => limits.get(id))
      }
    }
  }),
  defineMethod({
    name: 'agent.read',
    permission: 'workspace',
    params: AgentReadParams,
    handler: async (params, ctx): Promise<AgentReadResult> =>
      readAgentConversation(ctx, await resolveAgentConversation(ctx.runtime, params.id), params)
  }),
  defineMethod({
    name: 'agent.prompts',
    permission: 'workspace',
    params: AgentPromptsParams,
    handler: async (params, ctx): Promise<AgentPromptsResult> =>
      readAgentPrompts(ctx, await resolveAgentConversation(ctx.runtime, params.id))
  }),
  defineMethod({
    name: 'agent.answerPrompt',
    permission: 'workspace',
    params: AgentAnswerPromptParams,
    handler: async (params, ctx): Promise<AgentAnswerPromptResult> =>
      answerAgentPrompt(ctx, await resolveAgentConversation(ctx.runtime, params.id), params)
  }),
  defineMethod({
    name: 'agent.dismissPrompt',
    permission: 'workspace',
    params: AgentDismissPromptParams,
    handler: async (params, ctx): Promise<AgentDismissPromptResult> =>
      dismissAgentPrompt(ctx, await resolveAgentConversation(ctx.runtime, params.id), params)
  }),
  defineMethod({
    name: 'agent.send',
    permission: 'workspace',
    params: AgentSendParams,
    handler: async (params, ctx): Promise<AgentSendResult> =>
      sendAgentMessage(ctx, await resolveAgentConversation(ctx.runtime, params.id), params)
  }),
  defineMethod({
    name: 'agent.fork',
    permission: 'workspace',
    params: AgentForkParams,
    handler: async (params, ctx): Promise<AgentForkResult> =>
      forkAgentChat(ctx, await resolveAgentConversation(ctx.runtime, params.id), params)
  }),
  defineMethod({
    name: 'agent.close',
    permission: 'workspace',
    params: AgentCloseParams,
    handler: async (params, ctx): Promise<AgentCloseResult> =>
      closeAgentChat(ctx, await resolveAgentConversation(ctx.runtime, params.id), params)
  })
]
