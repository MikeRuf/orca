import { AGENT_CONVERSATION_REFUSAL_CODES as CODES } from '../../../shared/agent-conversations/agent-conversation-contracts'
import {
  agentPromptCliResolver,
  type AgentAnswerPromptResult,
  type AgentDismissPromptResult,
  type AgentPromptAnswerInput,
  type AgentPromptsResult
} from '../../../shared/agent-conversations/agent-prompt-contracts'
import { agentSessionPromptQuestions } from '../../../shared/agent-session/requests/prompts/agent-session-question-answer'
import { structuredAgentSessionPayloadFingerprint } from '../../../shared/agent-session/lifecycle/operations/structured-agent-session-mutation'
import type { StructuredAgentSessionHost } from '../../native-chat/agent-session-wire/host/structured-agent-session-host'
import type { RpcContext } from '../rpc/core'
import { assertBotGroupSessionAccess } from '../../bots/bot-group-session-access'
import {
  requireInstalledStructuredHost,
  requireStructuredAgentAudience
} from '../rpc/methods/structured-sessions/creation/structured-agent-session-gate'
import { sessionCallerOf } from '../orchestration/addressing/orchestration-caller-identity'
import { resolveLineageRunningSession } from '../orchestration/addressing/session-lineage/structured-session-lineage'
import { mintAgentSessionOperationId } from '../orchestration/mailbox/structured-pointer/structured-pointer-operation-id'
import { canonicalOrcaSessionId } from '../orchestration/addressing/session-lineage/canonical-orca-session-id'
import type { ResolvedAgentConversation } from './agent-conversation-address'
import { questionAnswers } from './agent-conversation-prompt-answers'
import { agentPromptState, promptView, type PromptItem } from './agent-conversation-prompt-views'
import { AgentConversationRefusal } from './agent-conversation-refusal'

type OpenChat = {
  orcaSessionId: string
  sessionId: string
  host: StructuredAgentSessionHost
  prompts: PromptItem[]
  working: boolean
}

/** The chat's running session and the prompts open in it now, read from its journal. */
async function openChat(ctx: RpcContext, resolved: ResolvedAgentConversation): Promise<OpenChat> {
  const { orcaSessionId } = resolved
  if (resolved.kind !== 'chat') {
    throw new AgentConversationRefusal(
      CODES.unavailable,
      `Agent ${orcaSessionId} runs in a terminal, whose dialogs Orca can't read or answer. Use \`orca terminal read\` and \`orca terminal send\` on its terminal.`
    )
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

export async function readAgentPrompts(
  ctx: RpcContext,
  resolved: ResolvedAgentConversation
): Promise<AgentPromptsResult> {
  const chat = await openChat(ctx, resolved)
  return {
    orcaSessionId: chat.orcaSessionId,
    promptState: agentPromptState(chat.working ? 'working' : 'done', chat.prompts),
    prompts: chat.prompts.flatMap((item) => promptView(item) ?? [])
  }
}

function pickPrompt(chat: OpenChat, promptId: string | undefined): PromptItem {
  const { prompts, orcaSessionId } = chat
  if (prompts.length === 0) {
    throw new AgentConversationRefusal(
      CODES.noPrompt,
      `Agent ${orcaSessionId} has no open question or permission prompt. Nothing was changed.`
    )
  }
  if (promptId === undefined) {
    if (prompts.length > 1) {
      throw new AgentConversationRefusal(
        CODES.invalidAnswer,
        `Agent ${orcaSessionId} has ${prompts.length} open prompts. Name one with \`--prompt <promptId>\` from \`orca agent prompts\`. Nothing was changed.`
      )
    }
    return prompts[0]
  }
  const item = prompts.find((prompt) => prompt.itemId === promptId)
  if (!item) {
    throw new AgentConversationRefusal(
      CODES.promptChanged,
      `Prompt ${promptId} is no longer open in agent ${orcaSessionId}. Run \`orca agent prompts\` to see what is. Nothing was changed.`
    )
  }
  return item
}

/** Who the host can vouch for, and the name the chat shows: the caller's own, else its chat's
 *  name, its paired device's, or the CLI. */
function resolver(
  ctx: RpcContext,
  target: OpenChat,
  store: Extract<ResolvedAgentConversation, { kind: 'chat' }>['store'],
  by: string | undefined
): { callerKey: string; name: string } {
  const session = sessionCallerOf(ctx.orchestrationCaller)?.sessionId
  if (session && canonicalOrcaSessionId(session, store) === target.orcaSessionId) {
    throw new AgentConversationRefusal(
      CODES.ownPrompt,
      'An agent cannot answer or dismiss its own prompt: it is asking someone else. Nothing was changed.'
    )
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

function envelopeFor(chat: OpenChat, method: string, fields: Record<string, unknown>) {
  const fence = chat.host.deps.store.getConversation(chat.sessionId)?.currentFence
  if (fence === undefined) {
    throw new AgentConversationRefusal(
      CODES.unavailable,
      `Agent ${chat.orcaSessionId} is opening or closing right now. Try again in a moment.`
    )
  }
  return {
    sessionId: chat.sessionId,
    clientOperationId: mintAgentSessionOperationId(Date.now()),
    expectedRuntimeFence: fence,
    payloadFingerprint: structuredAgentSessionPayloadFingerprint({
      method,
      sessionId: chat.sessionId,
      fields
    })
  }
}

function refusedByChat(chat: OpenChat, refusal: { code: string; message: string }): never {
  const settled =
    refusal.code === 'agent_session_item_revision_stale' ||
    refusal.code === 'agent_session_already_resolved'
  throw new AgentConversationRefusal(
    settled ? CODES.promptChanged : CODES.unavailable,
    settled
      ? `The prompt in agent ${chat.orcaSessionId} changed or was answered meanwhile. Run \`orca agent prompts\` to see what is open.`
      : `Agent ${chat.orcaSessionId}'s chat did not take it: ${refusal.message}`
  )
}

export async function answerAgentPrompt(
  ctx: RpcContext,
  resolved: ResolvedAgentConversation,
  request: { promptId?: string; by?: string; answers: readonly AgentPromptAnswerInput[] }
): Promise<AgentAnswerPromptResult> {
  const chat = await openChat(ctx, resolved)
  assertBotGroupSessionAccess(ctx.runtime, chat.sessionId)
  const item = pickPrompt(chat, request.promptId)
  if (item.body.kind !== 'question' || resolved.kind !== 'chat') {
    throw new AgentConversationRefusal(
      CODES.permissionPrompt,
      `Agent ${chat.orcaSessionId} is waiting on a permission prompt, which the CLI lists but does not answer. A person answers it in the agent's chat. Nothing was changed.`
    )
  }
  const questions = agentSessionPromptQuestions(item.body)
  const answers = questionAnswers(questions, request.answers)
  const who = resolver(ctx, chat, resolved.store, request.by)
  const fields = { itemId: item.itemId, expectedRevision: item.revision, answers }
  const result = await chat.host.respondToPrompt(
    { callerKey: who.callerKey },
    {
      envelope: envelopeFor(chat, 'agentSession.respondTo:question', fields),
      kind: 'question',
      ...fields
    }
  )
  if (!result.ok) {
    refusedByChat(chat, result.refusal)
  }
  // A same answer already on record also succeeds; it is this caller's only if recorded here.
  if (result.value.resolution.resolvedBy !== who.callerKey) {
    refusedByChat(chat, { code: 'agent_session_already_resolved', message: '' })
  }
  return {
    orcaSessionId: chat.orcaSessionId,
    promptId: item.itemId,
    answeredBy: who.name,
    answers: answers.flatMap((answer) => {
      if (answer.optionIds.length === 0 && answer.other === undefined) {
        return []
      }
      const question = questions.find(({ id }) => id === answer.questionId)
      return {
        question: question?.question ?? '',
        answer: [
          ...answer.optionIds.map(
            (id) => question?.options.find((option) => option.id === id)?.label ?? id
          ),
          ...(answer.other === undefined ? [] : [answer.other])
        ]
      }
    })
  }
}

/** Close the dialog unanswered, as its Dismiss button does: the agent is told nobody answered. */
export async function dismissAgentPrompt(
  ctx: RpcContext,
  resolved: ResolvedAgentConversation,
  request: { promptId?: string; by?: string }
): Promise<AgentDismissPromptResult> {
  const chat = await openChat(ctx, resolved)
  assertBotGroupSessionAccess(ctx.runtime, chat.sessionId)
  const item = pickPrompt(chat, request.promptId)
  if (item.body.kind !== 'question' || resolved.kind !== 'chat') {
    throw new AgentConversationRefusal(
      CODES.permissionPrompt,
      `Agent ${chat.orcaSessionId} is waiting on a permission prompt, which the CLI lists but does not dismiss. A person answers it in the agent's chat. Nothing was changed.`
    )
  }
  const who = resolver(ctx, chat, resolved.store, request.by)
  const prompt = { itemId: item.itemId, expectedRevision: item.revision }
  const result = await chat.host.cancel(
    { callerKey: who.callerKey },
    { envelope: envelopeFor(chat, 'agentSession.cancel', { prompt }), prompt }
  )
  if (!result.ok) {
    refusedByChat(chat, result.refusal)
  }
  return { orcaSessionId: chat.orcaSessionId, promptId: item.itemId, dismissedBy: who.name }
}
