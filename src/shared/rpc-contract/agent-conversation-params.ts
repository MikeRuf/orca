import * as z from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'
import { AGENT_STATUS_STATES } from '../agent-status/contracts/agent-status-types'
import { AGENT_READ_MAX_LIMIT } from '../agent-conversations/agent-conversation-contracts'
import { AGENT_PROMPT_BY_MAX_LENGTH } from '../agent-conversations/agent-prompt-contracts'
import {
  AGENT_FORK_MAX_TURNS_BACK,
  AGENT_FORK_NAME_MAX_LENGTH,
  AGENT_SEND_MESSAGE_MAX_LENGTH
} from '../agent-conversations/agent-send-contracts'
import { AGENT_SESSION_QUESTION_ANSWER_MAX_BYTES } from '../agent-session/requests/prompts/agent-session-question-answer'
import { requiredString } from './rpc-param-primitives'

// Not strict: a newer CLI's filters must not break an older host's list.
export const AgentListParams = lazyZodSchema(() =>
  z.object({
    worktreeId: z.string().min(1).optional(),
    state: z.enum(AGENT_STATUS_STATES).optional()
  })
)

export const AgentShowParams = lazyZodSchema(() =>
  z.object({
    id: requiredString('Missing agent ID')
  })
)

export const AgentReadParams = lazyZodSchema(() =>
  z.object({
    id: requiredString('Missing agent ID'),
    limit: z.number().int().positive().max(AGENT_READ_MAX_LIMIT).optional()
  })
)

export const AgentPromptsParams = lazyZodSchema(() =>
  z.object({
    id: requiredString('Missing agent ID')
  })
)

const promptTarget = () => ({
  id: requiredString('Missing agent ID'),
  /** Absent: the chat's only open prompt. */
  promptId: z.string().min(1).max(512).optional(),
  /** The name the chat shows beside the answer. */
  by: z.string().trim().min(1).max(AGENT_PROMPT_BY_MAX_LENGTH).optional()
})

export const AgentAnswerPromptParams = lazyZodSchema(() =>
  z.object({
    ...promptTarget(),
    answers: z
      .array(
        z
          .object({
            question: z.number().int().positive().max(64).optional(),
            option: z.string().min(1).max(1024).optional(),
            other: z.string().max(AGENT_SESSION_QUESTION_ANSWER_MAX_BYTES).optional()
          })
          .refine((answer) => (answer.option === undefined) !== (answer.other === undefined), {
            message: 'Each answer names one option or gives typed text'
          })
      )
      .min(1)
      .max(256)
  })
)

export const AgentDismissPromptParams = lazyZodSchema(() => z.object(promptTarget()))

const actingAs = () => z.string().trim().min(1).max(AGENT_PROMPT_BY_MAX_LENGTH).optional()
const messageText = () => z.string().trim().min(1).max(AGENT_SEND_MESSAGE_MAX_LENGTH)

export const AgentSendParams = lazyZodSchema(() =>
  z.object({
    id: requiredString('Missing agent ID'),
    message: messageText(),
    /** The name the message says it comes from. */
    by: actingAs()
  })
)

export const AgentCloseParams = lazyZodSchema(() =>
  z.object({
    id: requiredString('Missing agent ID'),
    /** The name recorded as having closed the chat. */
    by: actingAs()
  })
)

export const AgentForkParams = lazyZodSchema(() =>
  z.object({
    id: requiredString('Missing agent ID'),
    name: z.string().trim().min(1).max(AGENT_FORK_NAME_MAX_LENGTH).optional(),
    /** The new chat's first message; absent, it waits at rest. */
    prompt: messageText().optional(),
    /** Finished turns to leave out, counted back from the newest. */
    turnsBack: z.number().int().min(0).max(AGENT_FORK_MAX_TURNS_BACK).optional(),
    focus: z.boolean().optional(),
    by: actingAs()
  })
)
