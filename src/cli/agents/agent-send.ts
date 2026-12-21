import { readFileSync } from 'node:fs'
import type { CommandHandler } from '../dispatch/dispatch'
import {
  getOptionalNonNegativeIntegerFlag,
  getOptionalStringFlag,
  getRequiredStringFlag
} from '../arguments/flags'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'
import { AGENT_PROMPT_BY_MAX_LENGTH } from '../../shared/agent-conversations/agent-prompt-contracts'
import {
  AGENT_FORK_MAX_TURNS_BACK,
  AGENT_FORK_NAME_MAX_LENGTH,
  AGENT_SEND_MESSAGE_MAX_LENGTH,
  type AgentCloseResult,
  type AgentForkResult,
  type AgentSendResult
} from '../../shared/agent-conversations/agent-send-contracts'
import { agentUsageLimitWords } from '../../shared/agent-conversations/agent-usage-limit-words'
import { callAgentMethod } from './agent-method-call'

type Flags = Parameters<typeof getOptionalStringFlag>[0]

const CHAT_PANE_PREFIX = 'structured-agent-session-'

/** `orca agent send/fork/close`: a message into another chat, a copy of a chat in a new tab, and
 *  another chat's tab closed. */
export const AGENT_SEND_HANDLERS: Record<string, CommandHandler> = {
  'agent send': async ({ flags, client, json }) => {
    const message = messageText(flags, 'message', 'message-file')
    if (message === undefined) {
      throw new RuntimeClientError(
        'invalid_argument',
        'Give the text with --message <text> or --message-file <path>.'
      )
    }
    const result = await callAgentMethod<AgentSendResult>(client, 'agent.send', {
      id: chatId(flags, 'session'),
      message,
      ...actingAs(flags)
    })
    printResult(result, json, ({ sentBy, delivery }) =>
      delivery === 'sent'
        ? `Sent as ${sentBy}. The agent has the message and starts on it.`
        : `Queued as ${sentBy}. The agent takes it when its current turn ends (an open prompt holds that turn).`
    )
  },
  'agent fork': async ({ flags, client, json }) => {
    const name = getOptionalStringFlag(flags, 'name')?.trim()
    if (name !== undefined && (name.length === 0 || name.length > AGENT_FORK_NAME_MAX_LENGTH)) {
      throw new RuntimeClientError(
        'invalid_argument',
        `--name takes a tab name of 1 to ${AGENT_FORK_NAME_MAX_LENGTH} characters.`
      )
    }
    const turnsBack = getOptionalNonNegativeIntegerFlag(flags, 'turns-back')
    if (turnsBack !== undefined && turnsBack > AGENT_FORK_MAX_TURNS_BACK) {
      throw new RuntimeClientError(
        'invalid_argument',
        `--turns-back can be at most ${AGENT_FORK_MAX_TURNS_BACK}.`
      )
    }
    const prompt = messageText(flags, 'prompt', 'prompt-file')
    const result = await callAgentMethod<AgentForkResult>(client, 'agent.fork', {
      id: chatId(flags, 'from'),
      ...(name ? { name } : {}),
      ...(prompt === undefined ? {} : { prompt }),
      ...(turnsBack ? { turnsBack } : {}),
      ...(flags.has('focus') ? { focus: true } : {}),
      ...actingAs(flags)
    })
    printResult(result, json, formatAgentFork)
  },
  'agent close': async ({ flags, client, json }) => {
    const result = await callAgentMethod<AgentCloseResult>(client, 'agent.close', {
      id: agentCloseId(chatId(flags, 'session')),
      ...actingAs(flags)
    })
    printResult(
      result,
      json,
      ({ orcaSessionId, closedBy }) => `Closed ${orcaSessionId} as ${closedBy}.`
    )
  }
}

/** A full paneKey names the chat too, since that is what `worktree ps` prints. */
export function agentCloseId(raw: string): string {
  const id = raw.trim()
  return id.startsWith(CHAT_PANE_PREFIX) ? id.slice(CHAT_PANE_PREFIX.length).split(':')[0] : id
}

/** The chat, as the positional ID or the command's named flag (`--session`, `--from`). */
function chatId(flags: Flags, named: string): string {
  return getOptionalStringFlag(flags, named) ?? getRequiredStringFlag(flags, 'id')
}

function actingAs(flags: Flags): { by?: string } {
  const by = getOptionalStringFlag(flags, 'by')?.trim()
  if (by !== undefined && (by.length === 0 || by.length > AGENT_PROMPT_BY_MAX_LENGTH)) {
    throw new RuntimeClientError(
      'invalid_argument',
      `--by takes a name of 1 to ${AGENT_PROMPT_BY_MAX_LENGTH} characters.`
    )
  }
  return by ? { by } : {}
}

/** Text from the flag or from a file, which spares quoting a long brief in a shell. */
function messageText(flags: Flags, flag: string, fileFlag: string): string | undefined {
  const inline = getOptionalStringFlag(flags, flag)
  const file = getOptionalStringFlag(flags, fileFlag)
  if (inline !== undefined && file !== undefined) {
    throw new RuntimeClientError('invalid_argument', `Give --${flag} or --${fileFlag}, not both.`)
  }
  if (inline === undefined && file === undefined) {
    return undefined
  }
  let text: string
  try {
    text = (inline ?? readFileSync(file as string, 'utf8')).trim()
  } catch (error) {
    throw new RuntimeClientError(
      'invalid_argument',
      `Could not read --${fileFlag} ${file}: ${error instanceof Error ? error.message : String(error)}`
    )
  }
  if (text.length === 0 || text.length > AGENT_SEND_MESSAGE_MAX_LENGTH) {
    throw new RuntimeClientError(
      'invalid_argument',
      `--${flag} takes 1 to ${AGENT_SEND_MESSAGE_MAX_LENGTH} characters of text.`
    )
  }
  return text
}

export function formatAgentFork(result: AgentForkResult): string {
  return [
    `Forked ${result.forkedFrom} as ${result.forkedBy}.`,
    `New chat: ${result.orcaSessionId}${result.name ? ` (${result.name})` : ''}${result.focused ? ', focused' : ', in a tab beside the original'}`,
    `Copied through ${result.turnsBack === 0 ? 'its newest finished turn' : `the finished turn ${result.turnsBack} back`}, which ends: ${result.cutAfter || '(no text)'}`,
    ...(result.prompt
      ? [
          `Prompt ${result.prompt}.${
            result.usageLimit
              ? ` Its turn was refused: ${agentUsageLimitWords(result.usageLimit, null)}`
              : ''
          }`
        ]
      : ['It waits at rest. Start it with `orca agent send`.'])
  ].join('\n')
}
