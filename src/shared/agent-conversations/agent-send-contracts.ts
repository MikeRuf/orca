import type { AgentSessionUsageLimit } from '../agent-session/failures/agent-session-usage-limit'

/** `orca agent send` and `orca agent fork`: the shapes the CLI and the host share. */

/** Room for a brief; longer text belongs in a file the message points at. */
export const AGENT_SEND_MESSAGE_MAX_LENGTH = 32_000
export const AGENT_FORK_NAME_MAX_LENGTH = 120
export const AGENT_FORK_MAX_TURNS_BACK = 100

export type AgentSendDelivery = 'sent' | 'queued'

export type AgentSendResult = {
  orcaSessionId: string
  sentBy: string
  /** `sent` started a turn (or steered into the idle chat); `queued` waits for the turn that is
   *  running now, an open prompt included. */
  delivery: AgentSendDelivery
  clientMessageId: string
}

export type AgentForkResult = {
  /** The new chat. */
  orcaSessionId: string
  forkedFrom: string
  forkedBy: string
  name: string | null
  tabId: string | null
  focused: boolean
  /** The response of the original the copy ends with, and how many finished turns back it is. */
  throughItemId: string
  turnsBack: number
  /** The start of that response, to check the cut by eye. */
  cutAfter: string
  /** Present when `--prompt` was given: what became of it in the new chat. */
  prompt?: AgentSendDelivery
  /** The provider refused the prompt's turn at this limit. */
  usageLimit?: AgentSessionUsageLimit
}

export type AgentCloseResult = {
  orcaSessionId: string
  closedBy: string
  closed: true
}

/** The provider sees only the text, so the sender is said in it. */
export function agentCliMessageText(command: 'send' | 'fork', by: string, text: string): string {
  return `[Sent with \`orca agent ${command}\` by ${by}]\n\n${text}`
}
