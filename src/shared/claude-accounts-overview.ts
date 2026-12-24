import type { ProviderRateLimits } from './agent-usage/rate-limits/rate-limit-types'

/** Stands in for the login Claude uses with no managed account selected. */
export const CLAUDE_SYSTEM_ACCOUNT_ID = 'system'

export type ClaudeOverviewAccount = {
  id: string
  email: string | null
  organizationName: string | null
  /** Used by every project with no account of its own. */
  isDefault: boolean
  signedOut: boolean
  limits: ProviderRateLimits | null
  isFetching: boolean
}

export type ClaudeOverviewChat = {
  sessionId: string
  workspaceId: string
  title: string
  working: boolean
  /** Null until a launch recorded its account. */
  accountId: string | null
  /** Whether its agent runs now, so `accountId` is the account in use; absent on older hosts. */
  running?: boolean
  /** The account this chat was switched to; its next start runs there. */
  chosenAccountId?: string | null
  sessionTokens: number
  weeklyTokens: number
}

export type ClaudeAccountsOverview = {
  accounts: ClaudeOverviewAccount[]
  chats: ClaudeOverviewChat[]
  updatedAt: number
}

/** What `accounts.claudeSwitchAll` moved onto the account. */
export type ClaudeSwitchAllResult =
  | {
      status: 'switched'
      accountId: string
      /** The selection moved, so every chat that follows it moves too. */
      selectionChanged: boolean
      /** Projects whose own account setting now names the account. */
      projects: number
      /** Chats switched one by one in their composer that now name the account. */
      chats: number
    }
  | { status: 'refused'; reason: 'unknownAccount' | 'signedOut' }

/** A chat's points of a window's used percent; null until any chat on the account has tokens. */
export function claudeChatWindowShare(
  usedPercent: number | null,
  chatTokens: number,
  accountTokens: number
): number | null {
  if (usedPercent === null || accountTokens <= 0) {
    return null
  }
  return (usedPercent * chatTokens) / accountTokens
}
