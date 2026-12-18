import { CLAUDE_SYSTEM_ACCOUNT_ID } from '../../../shared/claude-accounts-overview'

export type ClaudeSwitchAllPlan = {
  select: boolean
  repoIds: string[]
  sessionIds: string[]
}

/**
 * What moves onto `to`: the selection (every chat and project with no account of its own
 * follows it), and each project or chat that names another account. With `from`, only
 * what names that one; `system` there means the selection is the provider's own login.
 */
export function planClaudeSwitchAll(input: {
  to: string
  from?: string
  selectedId: string | null
  repos: readonly { id: string; claudeAccountId?: string | null }[]
  chatAccountIds: Readonly<Record<string, string>>
}): ClaudeSwitchAllPlan {
  const { to, from, selectedId } = input
  const moves = (current: string): boolean =>
    current !== to && (from === undefined || current === from)
  return {
    select: moves(selectedId ?? CLAUDE_SYSTEM_ACCOUNT_ID),
    repoIds: input.repos
      .filter((repo) => repo.claudeAccountId && moves(repo.claudeAccountId))
      .map((repo) => repo.id),
    sessionIds: Object.entries(input.chatAccountIds)
      .filter(([, accountId]) => moves(accountId))
      .map(([sessionId]) => sessionId)
  }
}
