import type { AgentConversationRow } from '../../../shared/agent-conversations/agent-conversation-contracts'
import {
  AGENT_PROMPT_INPUT_SUMMARY_MAX_LENGTH,
  type AgentPendingPromptView,
  type AgentPromptOptionView,
  type AgentPromptState
} from '../../../shared/agent-conversations/agent-prompt-contracts'
import type {
  AgentJournalPromptOption,
  AgentJournalRenderItem
} from '../../../shared/agent-session/journal/agent-session-journal-types'
import { agentSessionPromptQuestions } from '../../../shared/agent-session/requests/prompts/agent-session-question-answer'
import type { AgentStatusState } from '../../../shared/agent-status/contracts/agent-status-types'

export type PromptItem = Pick<AgentJournalRenderItem, 'itemId' | 'revision' | 'body' | 'observedAt'>

/** Whether an agent can take work, from its row state and, for a chat this host runs, the prompts
 *  its last status publish listed. A terminal agent has only its hooks' report: `waiting` is a
 *  question it asked, `blocked` a permission it needs. */
export function agentPromptState(
  state: AgentConversationRow['state'],
  prompts: readonly Pick<PromptItem, 'body'>[] | undefined
): AgentPromptState {
  const first = prompts?.[0]?.body.kind
  if (first === 'question') {
    return 'blocked-on-question'
  }
  if (first === 'approval') {
    return 'blocked-on-permission'
  }
  // A chat whose publish lists no prompt is not held by one, whatever its row last said.
  const byRow: Record<AgentStatusState, AgentPromptState> = {
    working: 'working',
    waiting: prompts ? 'idle' : 'blocked-on-question',
    blocked: prompts ? 'idle' : 'blocked-on-permission',
    done: 'idle'
  }
  return byRow[state]
}

function optionViews(options: readonly AgentJournalPromptOption[]): AgentPromptOptionView[] {
  return options.map(({ label, description }, index) => ({
    index: index + 1,
    label,
    ...(description ? { description } : {})
  }))
}

export function promptView(item: PromptItem): AgentPendingPromptView | null {
  const { body } = item
  const target = {
    promptId: item.itemId,
    revision: item.revision,
    since: new Date(item.observedAt).toISOString()
  }
  if (body.kind === 'question') {
    return {
      kind: 'question',
      ...target,
      questions: agentSessionPromptQuestions(body).map((question, index) => ({
        index: index + 1,
        question: question.question,
        ...(question.header ? { header: question.header } : {}),
        multiSelect: question.multiSelect,
        options: optionViews(question.options),
        freeText: question.freeTextQuestionId !== undefined,
        optional: question.skippable === true
      }))
    }
  }
  if (body.kind !== 'approval') {
    return null
  }
  const input = (body.description || body.detail || '').slice(
    0,
    AGENT_PROMPT_INPUT_SUMMARY_MAX_LENGTH
  )
  return {
    kind: 'permission',
    ...target,
    tool: body.displayName || body.toolName || body.title,
    ...(input ? { input } : {}),
    options: optionViews(body.options),
    ...(body.personOnly ? { personOnly: true as const } : {})
  }
}
