/** What `orca agent prompts/answer/dismiss` exchange: a chat's open question dialog or permission
 *  prompt, read and answered from the CLI by another agent or a person at a shell. */

/** Whether an agent can take work now. `blocked-on-question` and `blocked-on-permission` mean a
 *  dialog is open and everything handed to the agent queues behind it. `conversation-missing`
 *  means the chat's saved provider conversation is gone from disk: it can never take another
 *  turn, and sends to it are refused. */
export const AGENT_PROMPT_STATES = [
  'working',
  'blocked-on-question',
  'blocked-on-permission',
  'idle',
  'conversation-missing'
] as const
export type AgentPromptState = (typeof AGENT_PROMPT_STATES)[number]

export type AgentPromptOptionView = {
  /** 1-based position, which `orca agent answer` takes in place of the label. */
  index: number
  label: string
  description?: string
}

export type AgentPromptQuestionView = {
  /** 1-based position, which `orca agent answer` names the question by. */
  index: number
  question: string
  header?: string
  multiSelect: boolean
  options: AgentPromptOptionView[]
  /** The question takes typed text in place of an option (`--other`). */
  freeText: boolean
  /** The dialog may be answered without answering this question. */
  optional: boolean
}

export type AgentPendingPromptView =
  | {
      kind: 'question'
      promptId: string
      revision: number
      /** When the prompt opened, ISO 8601. */
      since: string
      questions: AgentPromptQuestionView[]
    }
  | {
      kind: 'permission'
      promptId: string
      revision: number
      /** When the prompt opened, ISO 8601. */
      since: string
      /** The tool the agent asks to use, as its chat names it. */
      tool: string
      /** What the tool would do: the chat card's description or detail, shortened. */
      input?: string
      options: AgentPromptOptionView[]
      /** The agent lets only a person answer this one. */
      personOnly?: true
    }

export type AgentPromptsResult = {
  orcaSessionId: string
  promptState: AgentPromptState
  prompts: AgentPendingPromptView[]
}

/** One pick for one question: an offered option by label or 1-based index, or typed text. */
export type AgentPromptAnswerInput = {
  /** 1-based question position; absent names the only question. */
  question?: number
  option?: string
  other?: string
}

export type AgentPromptAnswerReceipt = {
  question: string
  /** The labels picked, then the typed text if any. */
  answer: string[]
}

export type AgentAnswerPromptResult = {
  orcaSessionId: string
  promptId: string
  answeredBy: string
  answers: AgentPromptAnswerReceipt[]
}

export type AgentDismissPromptResult = {
  orcaSessionId: string
  promptId: string
  dismissedBy: string
}

export const AGENT_PROMPT_BY_MAX_LENGTH = 80
export const AGENT_PROMPT_INPUT_SUMMARY_MAX_LENGTH = 2000

/** Leads the journal's `resolvedBy` for an answer or dismissal made through `orca agent`. The rest
 *  is `<who>:<name>`: who the host verified (a session id, `paired:<device>`, or `host` for a shell
 *  on this host), then the name the caller gave, percent-encoded. */
export const AGENT_PROMPT_CLI_RESOLVER_PREFIX = 'agent-cli:'

export function agentPromptCliResolver(verified: string, name: string): string {
  return `${AGENT_PROMPT_CLI_RESOLVER_PREFIX}${verified}:${encodeURIComponent(name)}`
}

/** The name a CLI answer was made under, or null when `resolvedBy` is some other resolver. */
export function agentPromptCliResolverName(resolvedBy: string | null | undefined): string | null {
  if (!resolvedBy?.startsWith(AGENT_PROMPT_CLI_RESOLVER_PREFIX)) {
    return null
  }
  const encoded = resolvedBy.slice(resolvedBy.lastIndexOf(':') + 1)
  try {
    return decodeURIComponent(encoded).trim() || null
  } catch {
    return null
  }
}
