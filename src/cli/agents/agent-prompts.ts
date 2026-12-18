import type { CommandHandler } from '../dispatch/dispatch'
import {
  getOptionalStringFlag,
  getRepeatedStringFlag,
  getRequiredStringFlag
} from '../arguments/flags'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'
import {
  AGENT_PROMPT_BY_MAX_LENGTH,
  type AgentAnswerPromptResult,
  type AgentDismissPromptResult,
  type AgentPendingPromptView,
  type AgentPromptAnswerInput,
  type AgentPromptsResult
} from '../../shared/agent-conversations/agent-prompt-contracts'
import { callAgentMethod } from './agent-method-call'

/** `orca agent prompts/answer/dismiss`: what a chat is waiting on, and settling its question dialog. */
export const AGENT_PROMPT_HANDLERS: Record<string, CommandHandler> = {
  'agent prompts': async ({ flags, client, json }) => {
    const result = await callAgentMethod<AgentPromptsResult>(client, 'agent.prompts', {
      id: promptChatId(flags)
    })
    printResult(result, json, formatAgentPrompts)
  },
  'agent answer': async ({ flags, client, json }) => {
    const answers = [
      ...getRepeatedStringFlag(flags, 'answer').map((value) => parseAnswer(value, 'option')),
      ...pairedAnswers(
        getRepeatedStringFlag(flags, 'question'),
        getRepeatedStringFlag(flags, 'option')
      ),
      ...getRepeatedStringFlag(flags, 'other').map((value) => parseAnswer(value, 'other'))
    ]
    if (answers.length === 0) {
      throw new RuntimeClientError(
        'invalid_argument',
        'Give at least one --answer <[question=]option> or --other <[question=]text>. See the options with `orca agent prompts <id>`.'
      )
    }
    const result = await callAgentMethod<AgentAnswerPromptResult>(client, 'agent.answerPrompt', {
      id: promptChatId(flags),
      answers,
      ...promptTarget(flags)
    })
    printResult(result, json, formatAgentAnswer)
  },
  'agent dismiss': async ({ flags, client, json }) => {
    const result = await callAgentMethod<AgentDismissPromptResult>(client, 'agent.dismissPrompt', {
      id: promptChatId(flags),
      ...promptTarget(flags)
    })
    printResult(
      result,
      json,
      ({ dismissedBy }) =>
        `Dismissed the question dialog as ${dismissedBy}. The agent was told nobody answered.`
    )
  }
}

type Flags = Parameters<typeof getOptionalStringFlag>[0]

/** The chat, as the positional ID or `--session`. */
function promptChatId(flags: Flags): string {
  return getOptionalStringFlag(flags, 'session') ?? getRequiredStringFlag(flags, 'id')
}

/** `--question 2 --option Tabs` pairs by position; one `--option` alone answers the only question. */
export function pairedAnswers(questions: string[], options: string[]): AgentPromptAnswerInput[] {
  if (questions.length === 0 && options.length === 1) {
    return [parseAnswer(options[0], 'option')]
  }
  if (questions.length !== options.length) {
    throw new RuntimeClientError(
      'invalid_argument',
      'Give each --question <n> its own --option <label or number>, in the same order.'
    )
  }
  return questions.map((question, index) => {
    if (!/^[1-9]\d{0,2}$/.test(question.trim())) {
      throw new RuntimeClientError(
        'invalid_argument',
        `--question takes a question number from \`orca agent prompts\`, not "${question}".`
      )
    }
    return { question: Number(question), option: options[index].trim() }
  })
}

/** `2=Tabs` answers question 2; a value with no leading `<number>=` answers the only question. */
export function parseAnswer(value: string, field: 'option' | 'other'): AgentPromptAnswerInput {
  const numbered = /^\s*([1-9]\d{0,2})\s*=([\s\S]*)$/.exec(value)
  const text = (numbered ? numbered[2] : value).trim()
  if (!text) {
    throw new RuntimeClientError(
      'invalid_argument',
      `--${field === 'option' ? 'answer' : 'other'} needs a value after "${value}".`
    )
  }
  return { ...(numbered ? { question: Number(numbered[1]) } : {}), [field]: text }
}

function promptTarget(flags: Flags) {
  const by = getOptionalStringFlag(flags, 'by')?.trim()
  if (by !== undefined && (by.length === 0 || by.length > AGENT_PROMPT_BY_MAX_LENGTH)) {
    throw new RuntimeClientError(
      'invalid_argument',
      `--by takes a name of 1 to ${AGENT_PROMPT_BY_MAX_LENGTH} characters.`
    )
  }
  const promptId = getOptionalStringFlag(flags, 'prompt')
  return { ...(by ? { by } : {}), ...(promptId ? { promptId } : {}) }
}

function formatPrompt(prompt: AgentPendingPromptView): string {
  const options = (
    indent: string,
    list: { index: number; label: string; description?: string }[]
  ) =>
    list.map(
      (option) =>
        `${indent}${option.index}. ${option.label}${option.description ? `: ${option.description}` : ''}`
    )
  if (prompt.kind === 'permission') {
    return [
      `Permission prompt ${prompt.promptId}, open since ${prompt.since}: ${prompt.tool}${prompt.personOnly ? ' (only a person may answer)' : ''}`,
      ...(prompt.input ? [`  ${prompt.input.replace(/\s+/g, ' ').slice(0, 400)}`] : []),
      ...options('  ', prompt.options)
    ].join('\n')
  }
  return [
    `Question dialog ${prompt.promptId}, open since ${prompt.since}`,
    ...prompt.questions.flatMap((question) => [
      `  Question ${question.index}${question.header ? ` [${question.header}]` : ''}: ${question.question}${
        question.multiSelect ? ' (pick any)' : ''
      }${question.optional ? ' (optional)' : ''}`,
      ...options('    ', question.options),
      ...(question.freeText ? ['    or type your own with --other'] : [])
    ])
  ].join('\n')
}

function formatAgentPrompts(result: AgentPromptsResult): string {
  return [
    `prompt state: ${result.promptState}`,
    ...(result.prompts.length === 0
      ? ['No open question or permission prompt.']
      : result.prompts.map(formatPrompt))
  ].join('\n')
}

function formatAgentAnswer(result: AgentAnswerPromptResult): string {
  return [
    `Answered as ${result.answeredBy}:`,
    ...result.answers.map(({ question, answer }) => `  ${question} → ${answer.join(', ')}`)
  ].join('\n')
}
