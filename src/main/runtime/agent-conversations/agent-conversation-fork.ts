import { randomUUID } from 'node:crypto'
import { AGENT_CONVERSATION_REFUSAL_CODES as CODES } from '../../../shared/agent-conversations/agent-conversation-contracts'
import type { AgentForkResult } from '../../../shared/agent-conversations/agent-send-contracts'
import { AGENT_SESSION_HISTORY_MAX_LIMIT } from '../../../shared/agent-session/agent-session-wire'
import { createOrcaSessionId } from '../../../shared/agent-session/identity/orca-session-address'
import { structuredAgentSessionCreateParams } from '../../../shared/agent-session/lifecycle/operations/structured-agent-session-create'
import { readAgentSessionHistoryFrame } from '../../native-chat/agent-session-wire/publication/history/agent-session-history-page'
import type { RpcContext } from '../rpc/core'
import {
  ensureStructuredHostInstalled,
  requireStructuredHost,
  structuredCallerFor
} from '../rpc/methods/structured-sessions/creation/structured-agent-session-gate'
import {
  commitStructuredAgentSessionCreate,
  prepareStructuredAgentSessionCreateForWorktree
} from '../rpc/methods/structured-sessions/creation/structured-agent-session-create'
import { resolveUncommittedStructuredCreate } from '../rpc/methods/structured-sessions/creation/structured-agent-session-precommit-refusal'
import type { ResolvedAgentConversation } from './agent-conversation-address'
import { agentCliCaller, openAgentChat } from './agent-conversation-chat-access'
import { agentForkPoints } from './agent-conversation-fork-point'
import { AgentConversationRefusal } from './agent-conversation-refusal'
import { deliverAgentCliMessage } from './agent-conversation-send'

const FORK_TERMINAL_HINT =
  "runs in a terminal, and only chats can be forked from the CLI. Fork it in its terminal with the agent's own command."

type ForkRequest = {
  name?: string
  prompt?: string
  turnsBack?: number
  focus?: boolean
  by?: string
}

/** Copy a chat's conversation, through a finished turn, into a new chat with its own tab beside
 *  the original. The original is not touched: its open prompt, queue and running turn stay. */
export async function forkAgentChat(
  ctx: RpcContext,
  resolved: ResolvedAgentConversation,
  request: ForkRequest
): Promise<AgentForkResult> {
  const chat = await openAgentChat(ctx, resolved, FORK_TERMINAL_HINT)
  if (resolved.kind !== 'chat') {
    throw new AgentConversationRefusal(CODES.unavailable, FORK_TERMINAL_HINT)
  }
  const { record, store } = resolved
  // A chat may fork itself: the copy ends before its own running turn.
  const who = agentCliCaller(ctx, chat, store, request.by)
  const turnsBack = request.turnsBack ?? 0
  const history = await readAgentSessionHistoryFrame(
    (await chat.host.conversation(chat.sessionId)).journal,
    { sessionId: chat.sessionId, direction: 'tail', limit: AGENT_SESSION_HISTORY_MAX_LIMIT },
    { scope: 'own-agent', acceptedUnopened: true }
  )
  const { page } = history.result
  const points = agentForkPoints(page.items, page.latestTurn)
  const cut = points[turnsBack]
  if (!cut) {
    throw new AgentConversationRefusal(
      CODES.noForkPoint,
      points.length === 0
        ? `Agent ${chat.orcaSessionId} has no finished response to fork from yet. Nothing was created.`
        : `Agent ${chat.orcaSessionId} has ${points.length} finished turn${points.length === 1 ? '' : 's'} within reach, so --turns-back can be at most ${points.length - 1}. Nothing was created.`
    )
  }
  const agent = record.provider
  const params = structuredAgentSessionCreateParams({
    sessionId: createOrcaSessionId(randomUUID),
    worktree: `id:${record.location.workspaceId}`,
    agent,
    forkFrom: { sessionId: chat.sessionId, throughItemId: cut.itemId },
    randomUuid: randomUUID
  })
  const sourceTabId = chat.host.getSessionTabId?.(chat.sessionId)
  const caller = structuredCallerFor(ctx)
  await ensureStructuredHostInstalled(ctx, agent)
  const host = requireStructuredHost(ctx, agent)
  const created = await host.serializeCreateIntent(caller.callerKey, params.envelope, async () => {
    const prepared = await resolveUncommittedStructuredCreate(
      () =>
        prepareStructuredAgentSessionCreateForWorktree({
          runtime: ctx.runtime,
          ensureHost: async () => host,
          envelope: params.envelope,
          worktree: params.worktree,
          agent,
          caller,
          structuredAgentCliSourceEvidence: ctx.structuredAgentCliSourceEvidence,
          forkFrom: params.forkFrom,
          atRest: true
        }),
      agent
    )
    if ('refusal' in prepared) {
      return { ok: false as const, refusal: prepared.refusal }
    }
    try {
      return await commitStructuredAgentSessionCreate({
        runtime: ctx.runtime,
        caller,
        prepared,
        // Someone else's screen: the tab appears beside the original without taking focus.
        activate: request.focus === true,
        ...(sourceTabId ? { tabPlacement: { afterTabId: sourceTabId } } : {})
      })
    } finally {
      await prepared.attachParams.fork?.prepared.close()
    }
  })
  if (!created.ok) {
    throw new AgentConversationRefusal(
      CODES.unavailable,
      `Agent ${chat.orcaSessionId} could not be forked: ${created.refusal.message}`
    )
  }
  const sessionId = created.value.sessionId
  const sourceName = store.getRecord(chat.sessionId)?.conversationName?.trim()
  const name = request.name ?? (sourceName ? `${sourceName} (fork)` : undefined)
  if (name) {
    await host.setUserConversationName(sessionId, name, 'rename')
  }
  const prompt = request.prompt
    ? await deliverAgentCliMessage(
        ctx,
        { orcaSessionId: sessionId, sessionId, host, fence: created.value.fence },
        who,
        'fork',
        request.prompt
      )
    : undefined
  return {
    orcaSessionId: sessionId,
    forkedFrom: chat.orcaSessionId,
    forkedBy: who.name,
    name: name ?? null,
    tabId: created.value.tabId ?? host.getSessionTabId?.(sessionId) ?? null,
    focused: request.focus === true,
    throughItemId: cut.itemId,
    turnsBack,
    cutAfter: cut.text,
    ...(prompt ? { prompt: prompt.delivery } : {}),
    ...(prompt?.usageLimit ? { usageLimit: prompt.usageLimit } : {})
  }
}
