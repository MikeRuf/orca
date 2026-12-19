import type { AgentStatusState } from '../agent-status/contracts/agent-status-types'
import type { RuntimeListingHostScope } from '../execution-host/runtime-listing-host-scope'
import type { AgentPromptState } from './agent-prompt-contracts'
import type { AgentSessionUsageLimit } from '../agent-session/failures/agent-session-usage-limit'

export type AgentConversationKind = 'chat' | 'terminal'

/** One open agent, chat or terminal, as `orca agent list` shows it. */
export type AgentConversationRow = {
  /** The conversation's Orca session ID (a chat's /clear root); null for a terminal agent the
   *  host has not named yet, which no command can address by ID. */
  orcaSessionId: string | null
  kind: AgentConversationKind
  agent: string | null
  state: AgentStatusState
  worktreeId: string
  workspace: string
  /** The workspace's project, so two workspaces on one branch name tell apart. */
  repo?: string
  hostId?: string
  paneKey: string
  title: string | null
  lastAssistantMessage: string | null
  updatedAt: number
  /** Whether the agent can take work now, or which kind of dialog holds it. Absent from hosts
   *  that predate it. */
  promptState?: AgentPromptState
  /** The provider's usage limit that ended the chat's latest turn, with nothing sent since. */
  usageLimit?: AgentSessionUsageLimit
}

export type AgentListResult = {
  agents: AgentConversationRow[]
  truncated: boolean
  /** The hosts this listing covered and those it did not; absent from hosts that predate it. */
  hostScope?: RuntimeListingHostScope
}

export type AgentShowResult = {
  orcaSessionId: string
  kind: AgentConversationKind
  /** Open places, each with the same title and last reply as its `list` row. */
  places: AgentConversationRow[]
}

export type AgentReadTool = { name: string; state?: string }

/** Every entry may say `shortened`: its text was cut to fit one reply; the app keeps it whole. */
export type AgentReadEntry = AgentReadEntryBody & { shortened?: true }

type AgentReadEntryBody =
  /** `tools`: the tool calls a transcript message made, folded into its one entry. */
  | { kind: 'message'; role: string; text: string; tools?: AgentReadTool[] }
  | ({ kind: 'tool' } & AgentReadTool)
  | { kind: 'approval' | 'question'; text: string; pending: boolean }
  /** `usageLimit`: the provider refused or cut the turn at this limit. */
  | { kind: 'error'; text: string; usageLimit?: AgentSessionUsageLimit }

export type AgentReadResult = {
  orcaSessionId: string
  kind: AgentConversationKind
  agent: string | null
  /** `chat`: the chat's own history; `transcript`: the terminal agent's transcript file. */
  source: 'chat' | 'transcript'
  /** The latest turn as this read's own history records it: `working`, an unfinished turn;
   *  `done`, an ended turn whose reply is in `entries`. Absent means unknown, never done. Live
   *  `agent list`/`show` may differ. A terminal agent that exited mid-turn may keep reading
   *  `working`; check `orca agent show`. */
  state?: AgentStatusState
  entries: AgentReadEntry[]
  /** Conversation content was omitted or an entry was shortened. */
  limited: boolean
}

export const AGENT_READ_DEFAULT_LIMIT = 20
export const AGENT_READ_MAX_LIMIT = 100

/** Codes `orca agent` refusals carry in `--json`; the message says what to do. */
export const AGENT_CONVERSATION_REFUSAL_CODES = {
  unknown: 'agent_unknown',
  providerId: 'agent_provider_id',
  terminalHandle: 'agent_terminal_handle',
  invalidId: 'agent_invalid_id',
  unavailable: 'agent_unavailable',
  noTranscript: 'agent_no_transcript',
  noPrompt: 'agent_no_prompt',
  promptChanged: 'agent_prompt_changed',
  invalidAnswer: 'agent_invalid_answer',
  permissionPrompt: 'agent_permission_prompt',
  ownPrompt: 'agent_own_prompt',
  ownChat: 'agent_own_chat',
  noForkPoint: 'agent_no_fork_point',
  conversationMissing: 'agent_conversation_missing',
  usageLimit: 'agent_usage_limit'
} as const
