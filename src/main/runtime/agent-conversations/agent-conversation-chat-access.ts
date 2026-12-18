import { AGENT_CONVERSATION_REFUSAL_CODES as CODES } from '../../../shared/agent-conversations/agent-conversation-contracts'
import { agentPromptCliResolver } from '../../../shared/agent-conversations/agent-prompt-contracts'
import { structuredAgentSessionPayloadFingerprint } from '../../../shared/agent-session/lifecycle/operations/structured-agent-session-mutation'
import type { StructuredAgentSessionHost } from '../../native-chat/agent-session-wire/host/structured-agent-session-host'
import type { RpcContext } from '../rpc/core'
import {
  requireInstalledStructuredHost,
  requireStructuredAgentAudience
} from '../rpc/methods/structured-sessions/creation/structured-agent-session-gate'
import { sessionCallerOf } from '../orchestration/addressing/orchestration-caller-identity'
import { resolveLineageRunningSession } from '../orchestration/addressing/session-lineage/structured-session-lineage'
import { mintAgentSessionOperationId } from '../orchestration/mailbox/structured-pointer/structured-pointer-operation-id'
import { canonicalOrcaSessionId } from '../orchestration/addressing/session-lineage/canonical-orca-session-id'
import type { ResolvedAgentConversation } from './agent-conversation-address'
import type { PromptItem } from './agent-conversation-prompt-views'
import { AgentConversationRefusal } from './agent-conversation-refusal'

type ChatStore = Extract<ResolvedAgentConversation, { kind: 'chat' }>['store']

export type OpenAgentChat = {
  orcaSessionId: string
  sessionId: string
  host: StructuredAgentSessionHost
  prompts: PromptItem[]
  working: boolean
}

/** The chat's running session and the prompts open in it now, read from its journal.
 *  `terminalHint` finishes "Agent <id> ..." for a terminal agent, naming the command to use. */
export async function openAgentChat(
  ctx: RpcContext,
  resolved: ResolvedAgentConversation,
  terminalHint: string
): Promise<OpenAgentChat> {
  const { orcaSessionId } = resolved
  if (resolved.kind !== 'chat') {
    throw new AgentConversationRefusal(CODES.unavailable, `Agent ${orcaSessionId} ${terminalHint}`)
  }
  const { record, store } = resolved
  requireStructuredAgentAudience(ctx, record.provider)
  const running = resolveLineageRunningSession(store, record.sessionId)
  if (running.kind !== 'here') {
    throw new AgentConversationRefusal(
      CODES.unavailable,
      running.kind === 'other-host'
        ? `Agent ${orcaSessionId} runs on another host. Run this there, or add \`--environment <host>\`.`
        : `Orca can't verify agent ${orcaSessionId}'s current conversation after /clear. Open the agent in Orca and try again.`
    )
  }
  const host = await requireInstalledStructuredHost(ctx, running.sessionId)
  const work = await host.currentWork(running.sessionId)
  return {
    orcaSessionId,
    sessionId: running.sessionId,
    host,
    prompts: work?.actionablePrompts() ?? [],
    working: work?.working() ?? false
  }
}

export type AgentCliCaller = { callerKey: string; name: string }

/** Who the host can vouch for, and the name the chat shows: the caller's own, else its chat's
 *  name, its paired device's, or the CLI. `own` refuses a chat acting on itself; absent allows it. */
export function agentCliCaller(
  ctx: RpcContext,
  target: Pick<OpenAgentChat, 'orcaSessionId'>,
  store: ChatStore,
  by: string | undefined,
  own?: { code: (typeof CODES)[keyof typeof CODES]; message: string }
): AgentCliCaller {
  const session = sessionCallerOf(ctx.orchestrationCaller)?.sessionId
  if (own && session && canonicalOrcaSessionId(session, store) === target.orcaSessionId) {
    throw new AgentConversationRefusal(own.code, own.message)
  }
  if (session) {
    const name = by ?? store.getRecord(session)?.conversationName?.trim()
    return {
      callerKey: agentPromptCliResolver(session, name || 'another agent'),
      name: name || 'another agent'
    }
  }
  if (ctx.caller?.kind === 'paired-device') {
    const name = by ?? ctx.runtime.readPairedDeviceName(ctx.caller.deviceId)?.trim()
    return {
      callerKey: agentPromptCliResolver(`paired:${ctx.caller.deviceId}`, name || 'a paired Orca'),
      name: name || 'a paired Orca'
    }
  }
  const name = by ?? 'the Orca CLI'
  return { callerKey: agentPromptCliResolver('host', name), name }
}

/** The fence a write to the chat must name, or a refusal while it opens or closes. */
export function agentChatFence(chat: OpenAgentChat): number {
  const fence = chat.host.deps.store.getConversation(chat.sessionId)?.currentFence
  if (fence === undefined) {
    throw new AgentConversationRefusal(
      CODES.unavailable,
      `Agent ${chat.orcaSessionId} is opening or closing right now. Try again in a moment.`
    )
  }
  return fence
}

export function agentChatEnvelope(
  chat: OpenAgentChat,
  method: string,
  fields: Record<string, unknown>
) {
  return {
    sessionId: chat.sessionId,
    clientOperationId: mintAgentSessionOperationId(Date.now()),
    expectedRuntimeFence: agentChatFence(chat),
    payloadFingerprint: structuredAgentSessionPayloadFingerprint({
      method,
      sessionId: chat.sessionId,
      fields
    })
  }
}
