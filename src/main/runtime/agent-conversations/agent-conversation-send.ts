import { AGENT_CONVERSATION_REFUSAL_CODES as CODES } from '../../../shared/agent-conversations/agent-conversation-contracts'
import type { AgentSessionUsageLimit } from '../../../shared/agent-session/failures/agent-session-usage-limit'
import { agentUsageLimitWords } from '../../../shared/agent-conversations/agent-usage-limit-words'
import {
  agentCliMessageText,
  type AgentSendDelivery,
  type AgentSendResult
} from '../../../shared/agent-conversations/agent-send-contracts'
import type { StructuredAgentSessionHost } from '../../native-chat/agent-session-wire/host/structured-agent-session-host'
import type { RpcContext } from '../rpc/core'
import { typedByOf } from '../rpc/callers/rpc-caller-typed-by'
import { mintAgentSessionOperationId } from '../orchestration/mailbox/structured-pointer/structured-pointer-operation-id'
import { sendAgentTurn } from '../orchestration/turn-delivery/send-agent-turn'
import type { ResolvedAgentConversation } from './agent-conversation-address'
import {
  agentChatFence,
  agentCliCaller,
  openAgentChat,
  type AgentCliCaller
} from './agent-conversation-chat-access'
import { AgentConversationRefusal } from './agent-conversation-refusal'
import { watchUsageLimitRefusal } from './agent-conversation-usage-limit'
import {
  claudeConversationPresence,
  missingConversationMessage
} from '../../claude/transcripts/claude-conversation-presence'

const SEND_TERMINAL_HINT =
  'runs in a terminal, which takes typed input. Use `orca terminal send` on its terminal.'

// The send answers once the chat has taken the message; it does not wait out a slow agent start.
const SEND_SETTLE_BUDGET_MS = 20_000

/** One message into a chat as the person's own relayed words, which is what starts a turn in a
 *  chat that is idle or whose last turn failed. Agent mail (`orchestration send`) waits behind a
 *  failed turn by design; this is the way through for someone speaking for the person. */
export async function deliverAgentCliMessage(
  ctx: RpcContext,
  chat: {
    orcaSessionId: string
    sessionId: string
    host: StructuredAgentSessionHost
    fence: number
  },
  who: AgentCliCaller,
  command: 'send' | 'fork',
  text: string
): Promise<{
  delivery: AgentSendDelivery
  clientMessageId: string
  usageLimit?: AgentSessionUsageLimit
}> {
  const watch = await watchUsageLimitRefusal(chat.host, chat.sessionId)
  try {
    const sent = await deliverTurn(ctx, chat, who, command, text)
    const usageLimit = sent.delivery === 'sent' ? await watch.refusal() : null
    return { ...sent, ...(usageLimit ? { usageLimit } : {}) }
  } finally {
    watch.stop()
  }
}

async function deliverTurn(
  ctx: RpcContext,
  chat: Parameters<typeof deliverAgentCliMessage>[1],
  who: AgentCliCaller,
  command: 'send' | 'fork',
  text: string
): Promise<{ delivery: AgentSendDelivery; clientMessageId: string }> {
  const typedBy = typedByOf(ctx)
  const outcome = await sendAgentTurn({
    kind: 'structured-session',
    host: chat.host,
    sessionId: chat.sessionId,
    callerKey: who.callerKey,
    budgetMs: SEND_SETTLE_BUDGET_MS,
    turn: {
      body: {
        kind: 'message',
        role: 'user',
        blocks: [{ type: 'text', text: agentCliMessageText(command, who.name, text) }],
        ...(typedBy ? { typedBy } : {})
      },
      operationId: mintAgentSessionOperationId(Date.now()),
      expectedRuntimeFence: chat.fence,
      // A running turn, an open prompt included, keeps its course; the message follows it.
      delivery: 'queue',
      personsMessage: true
    }
  })
  if (outcome.kind === 'refused') {
    throw new AgentConversationRefusal(
      CODES.unavailable,
      `Agent ${chat.orcaSessionId}'s chat did not take the message: ${outcome.refusal.message}`
    )
  }
  return { delivery: outcome.kind, clientMessageId: outcome.clientMessageId }
}

export async function sendAgentMessage(
  ctx: RpcContext,
  resolved: ResolvedAgentConversation,
  request: { message: string; by?: string }
): Promise<AgentSendResult> {
  const chat = await openAgentChat(ctx, resolved, SEND_TERMINAL_HINT)
  if (resolved.kind !== 'chat') {
    throw new AgentConversationRefusal(CODES.unavailable, SEND_TERMINAL_HINT)
  }
  const who = agentCliCaller(ctx, chat, resolved.store, request.by, {
    code: CODES.ownChat,
    message: 'An agent cannot send a message to its own chat. Nothing was sent.'
  })
  // Refused before anything is queued: a chat with no saved conversation fails every start, and
  // the message would otherwise sit unseen behind that failure while the sender hears "sent".
  // The resolver's own store, which it opened itself when the host had none registered yet.
  const running = resolved.store.getRecord(chat.sessionId)
  if (running && claudeConversationPresence(running) === 'missing') {
    throw new AgentConversationRefusal(
      CODES.conversationMissing,
      `${missingConversationMessage(chat.orcaSessionId)} Nothing was sent.`
    )
  }
  const { usageLimit, ...sent } = await deliverAgentCliMessage(
    ctx,
    { ...chat, fence: agentChatFence(chat) },
    who,
    'send',
    request.message
  )
  if (usageLimit) {
    throw new AgentConversationRefusal(
      CODES.usageLimit,
      `${agentUsageLimitWords(usageLimit, running?.provider ?? null)} Agent ${chat.orcaSessionId} has the message in its chat, but the turn was refused, so nothing is working on it. Switch the chat's account, or continue it after the reset.`
    )
  }
  return { orcaSessionId: chat.orcaSessionId, sentBy: who.name, ...sent }
}
