import type { CommandHandler } from '../dispatch/dispatch'
import {
  getOptionalPositiveIntegerFlag,
  getOptionalStringFlag,
  getRepeatedStringFlag,
  getRequiredStringFlag
} from '../arguments/flags'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'
import type { RuntimeClient } from '../runtime/client'
import { getOptionalWorktreeSelector } from '../workspace-selection/workspace-selector'
import {
  annotateOmittedHostScope,
  formatListingHostScope,
  type WithAnnotatedHostScope
} from '../hosts/omitted-host-scope-selectors'
import {
  AGENT_READ_MAX_LIMIT,
  type AgentConversationRow,
  type AgentListResult,
  type AgentReadEntry,
  type AgentReadResult,
  type AgentReadTool,
  type AgentShowResult
} from '../../shared/agent-conversations/agent-conversation-contracts'
import {
  AGENT_PROMPT_BY_MAX_LENGTH,
  type AgentAnswerPromptResult,
  type AgentDismissPromptResult,
  type AgentPendingPromptView,
  type AgentPromptAnswerInput,
  type AgentPromptsResult
} from '../../shared/agent-conversations/agent-prompt-contracts'
import { AGENT_STATUS_STATES } from '../../shared/agent-status/contracts/agent-status-types'
import type { RuntimeWorktreeRecord } from '../../shared/worktree/catalog/runtime-worktree-contracts'
import { ORCA_SESSION_ADDRESS_PREFIX } from '../../shared/agent-session/identity/orca-session-address-prefix'
import {
  AGENT_SESSION_UNATTACHED_REFUSAL_CODE,
  isUnattachedAgentSessionReadRefusal
} from '../../shared/agent-session/failures/structured-agent-session-read-refusal'

export const AGENT_CONVERSATION_HANDLERS: Record<string, CommandHandler> = {
  'agent list': async ({ flags, client, cwd, json }) => {
    const state = getOptionalStringFlag(flags, 'state')
    if (state !== undefined && !AGENT_STATUS_STATES.some((known) => known === state)) {
      throw new RuntimeClientError(
        'invalid_argument',
        `--state must be one of: ${AGENT_STATUS_STATES.join(', ')}.`
      )
    }
    const selector = await getOptionalWorktreeSelector(flags, 'worktree', cwd, client)
    const worktreeId = selector
      ? (
          await client.call<{ worktree: RuntimeWorktreeRecord }>('worktree.show', {
            worktree: selector,
            matchFolderWorkspaces: true
          })
        ).result.worktree.id
      : undefined
    const result = await callAgentMethod<WithAnnotatedHostScope<AgentListResult>>(
      client,
      'agent.list',
      { ...(worktreeId ? { worktreeId } : {}), ...(state ? { state } : {}) }
    )
    await annotateOmittedHostScope(result.result)
    printResult(result, json, formatAgentList)
  },
  'agent show': async ({ flags, client, json }) => {
    const result = await callAgentMethod<AgentShowResult>(client, 'agent.show', {
      id: getRequiredStringFlag(flags, 'id')
    })
    printResult(result, json, formatAgentShow)
  },
  'agent read': async ({ flags, client, json }) => {
    const limit = getOptionalPositiveIntegerFlag(flags, 'limit')
    if (limit !== undefined && limit > AGENT_READ_MAX_LIMIT) {
      throw new RuntimeClientError(
        'invalid_argument',
        `--limit can be at most ${AGENT_READ_MAX_LIMIT}.`
      )
    }
    const result = await callAgentMethod<AgentReadResult>(client, 'agent.read', {
      id: getRequiredStringFlag(flags, 'id'),
      ...(limit !== undefined ? { limit } : {})
    })
    printResult(result, json, formatAgentRead)
  },
  'agent prompts': async ({ flags, client, json }) => {
    const result = await callAgentMethod<AgentPromptsResult>(client, 'agent.prompts', {
      id: getRequiredStringFlag(flags, 'id')
    })
    printResult(result, json, formatAgentPrompts)
  },
  'agent answer': async ({ flags, client, json }) => {
    const answers = [
      ...getRepeatedStringFlag(flags, 'answer').map((value) => parseAnswer(value, 'option')),
      ...getRepeatedStringFlag(flags, 'other').map((value) => parseAnswer(value, 'other'))
    ]
    if (answers.length === 0) {
      throw new RuntimeClientError(
        'invalid_argument',
        'Give at least one --answer <[question=]option> or --other <[question=]text>. See the options with `orca agent prompts <id>`.'
      )
    }
    const result = await callAgentMethod<AgentAnswerPromptResult>(client, 'agent.answerPrompt', {
      id: getRequiredStringFlag(flags, 'id'),
      answers,
      ...promptTarget(flags)
    })
    printResult(result, json, formatAgentAnswer)
  },
  'agent dismiss': async ({ flags, client, json }) => {
    const result = await callAgentMethod<AgentDismissPromptResult>(client, 'agent.dismissPrompt', {
      id: getRequiredStringFlag(flags, 'id'),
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

function promptTarget(flags: Parameters<typeof getOptionalStringFlag>[0]) {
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
      `Permission prompt ${prompt.promptId}: ${prompt.tool}${prompt.personOnly ? ' (only a person may answer)' : ''}`,
      ...(prompt.input ? [`  ${prompt.input.replace(/\s+/g, ' ').slice(0, 400)}`] : []),
      ...options('  ', prompt.options)
    ].join('\n')
  }
  return [
    `Question dialog ${prompt.promptId}`,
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

async function callAgentMethod<TResult>(client: RuntimeClient, method: string, params: unknown) {
  return client.call<TResult>(method, params).catch((error: unknown) => {
    if (!(error instanceof RuntimeClientError)) {
      throw error
    }
    if (error.code === 'method_not_found') {
      throw new RuntimeClientError(
        'incompatible_runtime',
        'This Orca host has no agent commands yet. Update Orca on that host to use agent commands.'
      )
    }
    // Chat reads answer with bare wire codes; say what they mean.
    if ([error.code, error.message].includes('structured_agent_session_unsupported')) {
      throw new RuntimeClientError(
        'incompatible_runtime',
        "This Orca host can't read that chat from the CLI. Update Orca on that host, or check that it has chats turned on."
      )
    }
    if (isUnattachedAgentSessionReadRefusal(error)) {
      throw new RuntimeClientError(
        AGENT_SESSION_UNATTACHED_REFUSAL_CODE,
        'That chat is opening or closing right now. Try again in a moment.'
      )
    }
    throw error
  })
}

function address(row: { orcaSessionId: string | null }): string {
  return row.orcaSessionId
    ? `${ORCA_SESSION_ADDRESS_PREFIX}${row.orcaSessionId}`
    : 'none yet (Orca names a terminal agent after its first report)'
}

function formatAgentRow(row: AgentConversationRow): string {
  return [
    `${row.repo ? `${row.repo} › ` : ''}${row.workspace} · ${row.agent ?? 'agent'} ${row.kind} · ${row.state}${
      row.promptState?.startsWith('blocked-') ? ` · ${row.promptState}` : ''
    }`,
    `  id: ${address(row)}`,
    ...(row.title ? [`  title: ${row.title}`] : []),
    ...(row.lastAssistantMessage
      ? [`  last reply: ${row.lastAssistantMessage.replace(/\s+/g, ' ').slice(0, 200)}`]
      : [])
  ].join('\n')
}

function formatAgentList(result: WithAnnotatedHostScope<AgentListResult>): string {
  const scope = result.hostScope
  const lines = [
    result.agents.length === 0 ? 'No open agents.' : result.agents.map(formatAgentRow).join('\n\n')
  ]
  if (result.truncated) {
    lines.push(
      '',
      'This list is incomplete: this host has too many workspaces to check them all. Narrow it with `--worktree <selector>`.'
    )
  }
  // Agents on hosts this one does not list are reached by running there or with --environment.
  if (!scope || scope.omittedHostIds.length > 0) {
    lines.push('', formatListingHostScope(scope))
  }
  return lines.join('\n')
}

function formatAgentShow(result: AgentShowResult): string {
  const id = `${ORCA_SESSION_ADDRESS_PREFIX}${result.orcaSessionId}`
  if (result.places.length === 0) {
    return `Agent ${id} (${result.kind}) isn't open in any workspace right now.`
  }
  return result.places.map(formatAgentRow).join('\n\n')
}

function formatTool(tool: AgentReadTool): string {
  return `[tool ${tool.name}${tool.state ? `: ${tool.state}` : ''}]`
}

function formatAgentRead(result: AgentReadResult): string {
  const lines = result.entries.map((entry) =>
    entry.shortened
      ? `${formatEntry(entry)}\n[shortened to fit; open it in Orca to see it whole]`
      : formatEntry(entry)
  )
  if (result.limited) {
    lines.push('[Some conversation content was omitted or shortened; open it in Orca to see more.]')
  } else if (lines.length === 0) {
    lines.push('Nothing new.')
  }
  if (result.state) {
    lines.unshift(`state: ${result.state}`)
  }
  return lines.join('\n')
}

function formatEntry(entry: AgentReadEntry): string {
  if (entry.kind === 'message') {
    return [
      ...(entry.text ? [`${entry.role}: ${entry.text}`] : []),
      ...(entry.tools ?? []).map((tool) => formatTool(tool))
    ].join('\n')
  }
  if (entry.kind === 'error') {
    return `[error] ${entry.text}`
  }
  if (entry.kind === 'tool') {
    return formatTool(entry)
  }
  return `[${entry.kind}${entry.pending ? ', waiting for an answer' : ''}] ${entry.text}`
}
