import { AGENT_CONVERSATION_REFUSAL_CODES as CODES } from '../../../shared/agent-conversations/agent-conversation-contracts'
import type { AgentCloseResult } from '../../../shared/agent-conversations/agent-send-contracts'
import type { RpcContext } from '../rpc/core'
import { requireStructuredAgentAudience } from '../rpc/methods/structured-sessions/creation/structured-agent-session-gate'
import { closeStructuredAgentSessionTab } from '../rpc/methods/structured-sessions/conversation/structured-agent-session-close-method'
import { resolveLineageRunningSession } from '../orchestration/addressing/session-lineage/structured-session-lineage'
import type { ResolvedAgentConversation } from './agent-conversation-address'
import { agentCliCaller } from './agent-conversation-chat-access'
import { AgentConversationRefusal } from './agent-conversation-refusal'

/** `orca agent close`: another chat's tab closed from outside, as its close button would. A chat
 *  at rest closes too, so this does not ask for a running session the way send and fork do. */
export async function closeAgentChat(
  ctx: RpcContext,
  resolved: ResolvedAgentConversation,
  request: { by?: string }
): Promise<AgentCloseResult> {
  const { orcaSessionId } = resolved
  if (resolved.kind !== 'chat') {
    throw new AgentConversationRefusal(
      CODES.unavailable,
      `Agent ${orcaSessionId} runs in a terminal. Use \`orca terminal close\` on its terminal.`
    )
  }
  const { record, store } = resolved
  requireStructuredAgentAudience(ctx, record.provider)
  // Why refuse: a chat that closes itself cuts off its own turn and can never report having done it.
  const who = agentCliCaller(ctx, { orcaSessionId }, store, request.by, {
    code: CODES.ownChat,
    message:
      'An agent cannot close its own chat with `orca agent close`. Nothing was closed. Ask the person or another agent to close it.'
  })
  const running = resolveLineageRunningSession(store, record.sessionId)
  if (running.kind === 'other-host') {
    throw new AgentConversationRefusal(
      CODES.unavailable,
      `Agent ${orcaSessionId} runs on another host. Run this there, or add \`--environment <host>\`.`
    )
  }
  // After /clear the tab belongs to the newest session of the lineage; unknown falls back to the record.
  const sessionId = running.kind === 'here' ? running.sessionId : record.sessionId
  await closeStructuredAgentSessionTab(ctx, sessionId)
  return { orcaSessionId, closedBy: who.name, closed: true }
}
