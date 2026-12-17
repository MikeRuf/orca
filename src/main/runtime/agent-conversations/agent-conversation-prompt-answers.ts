import { AGENT_CONVERSATION_REFUSAL_CODES as CODES } from '../../../shared/agent-conversations/agent-conversation-contracts'
import type { AgentPromptAnswerInput } from '../../../shared/agent-conversations/agent-prompt-contracts'
import type { AgentJournalQuestion } from '../../../shared/agent-session/journal/agent-session-journal-types'
import type { AgentSessionQuestionAnswer } from '../../../shared/agent-session/requests/prompts/agent-session-question-answer'
import { nativeChatQuestionOptionLabel } from '../../../shared/native-chat/input/questions/native-chat-question-option-label'
import { AgentConversationRefusal } from './agent-conversation-refusal'

const sameLabel = (a: string, b: string): boolean =>
  a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase()

function pickOption(question: AgentJournalQuestion, position: number, wanted: string) {
  const { options } = question
  const byLabel = options.filter(
    ({ label }) =>
      sameLabel(label, wanted) || sameLabel(nativeChatQuestionOptionLabel(label).shown, wanted)
  )
  if (byLabel.length === 1) {
    return byLabel[0]
  }
  const index = /^[1-9]\d*$/.test(wanted.trim()) ? Number(wanted.trim()) : null
  const byIndex = index === null ? undefined : options[index - 1]
  if (byLabel.length === 0 && byIndex) {
    return byIndex
  }
  throw new AgentConversationRefusal(
    CODES.invalidAnswer,
    `Question ${position} has no ${byLabel.length > 1 ? 'single ' : ''}option "${wanted}". Its options: ${options.map((option, at) => `${at + 1}. ${option.label}`).join('; ') || 'none (it takes typed text)'}. Nothing was changed.`
  )
}

/** The host's answer fields for the picks, refused unless they answer the dialog as its card would let a person. */
export function questionAnswers(
  questions: AgentJournalQuestion[],
  inputs: readonly AgentPromptAnswerInput[]
): AgentSessionQuestionAnswer[] {
  const picks = new Map<number, AgentSessionQuestionAnswer>()
  for (const input of inputs) {
    if (input.question === undefined && questions.length > 1) {
      throw new AgentConversationRefusal(
        CODES.invalidAnswer,
        `This dialog asks ${questions.length} questions, so each answer names its question: \`--answer 1=<option>\`. Nothing was changed.`
      )
    }
    const position = input.question ?? 1
    const question = questions[position - 1]
    if (!question) {
      throw new AgentConversationRefusal(
        CODES.invalidAnswer,
        `This dialog has no question ${position}; it asks ${questions.length}. Nothing was changed.`
      )
    }
    const answer = picks.get(position) ?? { questionId: question.id, optionIds: [] }
    if (input.other !== undefined) {
      if (question.freeTextQuestionId === undefined) {
        throw new AgentConversationRefusal(
          CODES.invalidAnswer,
          `Question ${position} takes only its listed options, not typed text. Nothing was changed.`
        )
      }
      answer.other = input.other
    } else if (input.option !== undefined) {
      const option = pickOption(question, position, input.option)
      if (!answer.optionIds.includes(option.id)) {
        answer.optionIds.push(option.id)
      }
    }
    if (
      !question.multiSelect &&
      answer.optionIds.length + (answer.other === undefined ? 0 : 1) > 1
    ) {
      throw new AgentConversationRefusal(
        CODES.invalidAnswer,
        `Question ${position} takes one answer. Nothing was changed.`
      )
    }
    picks.set(position, answer)
  }
  const missing = questions.flatMap((question, index) =>
    picks.has(index + 1) || question.skippable ? [] : [index + 1]
  )
  if (missing.length > 0 || picks.size === 0) {
    throw new AgentConversationRefusal(
      CODES.invalidAnswer,
      missing.length > 0
        ? `Question${missing.length > 1 ? 's' : ''} ${missing.join(', ')} still need${missing.length > 1 ? '' : 's'} an answer; the dialog is answered all at once. Nothing was changed.`
        : 'Give at least one answer; to close the dialog unanswered use `orca agent dismiss`. Nothing was changed.'
    )
  }
  // The chat takes one entry per question; an optional one left alone goes empty.
  return questions.map(
    (question, index) => picks.get(index + 1) ?? { questionId: question.id, optionIds: [] }
  )
}
