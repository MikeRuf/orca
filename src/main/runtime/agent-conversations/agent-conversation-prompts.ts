import { AGENT_CONVERSATION_REFUSAL_CODES as CODES } from '../../../shared/agent-conversations/agent-conversation-contracts'
import type {
  AgentAnswerPromptResult,
  AgentDismissPromptResult,
  AgentPromptAnswerInput,
  AgentPromptsResult
} from '../../../shared/agent-conversations/agent-prompt-contracts'
import { agentSessionPromptQuestions } from '../../../shared/agent-session/requests/prompts/agent-session-question-answer'
import type { RpcContext } from '../rpc/core'
import { assertBotGroupSessionAccess } from '../../bots/bot-group-session-access'
import type { ResolvedAgentConversation } from './agent-conversation-address'
import { questionAnswers } from './agent-conversation-prompt-answers'
import { agentPromptState, promptView, type PromptItem } from './agent-conversation-prompt-views'
import { AgentConversationRefusal } from './agent-conversation-refusal'
import {
  agentChatEnvelope,
  agentCliCaller,
  openAgentChat,
  type OpenAgentChat
} from './agent-conversation-chat-access'

const PROMPT_TERMINAL_HINT =
  "runs in a terminal, whose dialogs Orca can't read or answer. Use `orca terminal read` and `orca terminal send` on its terminal."

export async function readAgentPrompts(
  ctx: RpcContext,
  resolved: ResolvedAgentConversation
): Promise<AgentPromptsResult> {
  const chat = await openAgentChat(ctx, resolved, PROMPT_TERMINAL_HINT)
  return {
    orcaSessionId: chat.orcaSessionId,
    promptState: agentPromptState(chat.working ? 'working' : 'done', chat.prompts),
    prompts: chat.prompts.flatMap((item) => promptView(item) ?? [])
  }
}

function pickPrompt(chat: OpenAgentChat, promptId: string | undefined): PromptItem {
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

const OWN_PROMPT =
  'An agent cannot answer or dismiss its own prompt: it is asking someone else. Nothing was changed.'

function refusedByChat(chat: OpenAgentChat, refusal: { code: string; message: string }): never {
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
  const chat = await openAgentChat(ctx, resolved, PROMPT_TERMINAL_HINT)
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
  const who = agentCliCaller(ctx, chat, resolved.store, request.by, {
    code: CODES.ownPrompt,
    message: OWN_PROMPT
  })
  const fields = { itemId: item.itemId, expectedRevision: item.revision, answers }
  const result = await chat.host.respondToPrompt(
    { callerKey: who.callerKey },
    {
      envelope: agentChatEnvelope(chat, 'agentSession.respondTo:question', fields),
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
  const chat = await openAgentChat(ctx, resolved, PROMPT_TERMINAL_HINT)
  assertBotGroupSessionAccess(ctx.runtime, chat.sessionId)
  const item = pickPrompt(chat, request.promptId)
  if (item.body.kind !== 'question' || resolved.kind !== 'chat') {
    throw new AgentConversationRefusal(
      CODES.permissionPrompt,
      `Agent ${chat.orcaSessionId} is waiting on a permission prompt, which the CLI lists but does not dismiss. A person answers it in the agent's chat. Nothing was changed.`
    )
  }
  const who = agentCliCaller(ctx, chat, resolved.store, request.by, {
    code: CODES.ownPrompt,
    message: OWN_PROMPT
  })
  const prompt = { itemId: item.itemId, expectedRevision: item.revision }
  const result = await chat.host.cancel(
    { callerKey: who.callerKey },
    { envelope: agentChatEnvelope(chat, 'agentSession.cancel', { prompt }), prompt }
  )
  if (!result.ok) {
    refusedByChat(chat, result.refusal)
  }
  return { orcaSessionId: chat.orcaSessionId, promptId: item.itemId, dismissedBy: who.name }
}
