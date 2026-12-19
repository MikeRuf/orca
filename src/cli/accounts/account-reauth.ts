import type { HandlerContext } from '../dispatch/dispatch'
import { RuntimeClientError } from '../runtime/connection/types'
import type {
  ClaudeManagedAccountSummary,
  ClaudeRateLimitAccountsState
} from '../../shared/agent-accounts/managed-account-types'
import { claudeAccounts, readAgentFlag, resolveSavedAccountId } from './account-selection'

/** The saved account `orca account reauth` signs in again. Read before a browser is opened. */
export async function readReauthAccountId(
  ctx: HandlerContext
): Promise<ClaudeManagedAccountSummary> {
  if (readAgentFlag(ctx) !== 'claude') {
    throw new RuntimeClientError('invalid_argument', 'reauth supports --agent claude only.')
  }
  const name = ctx.flags.get('account')
  if (typeof name !== 'string' || !name.trim()) {
    throw new RuntimeClientError(
      'invalid_argument',
      'Use --account <id|email|label> from `orca account list`.'
    )
  }
  const provider = claudeAccounts(ctx)
  const id = resolveSavedAccountId(provider.label, await provider.choices(), name.trim())
  const { result } = await ctx.client.call<{ claude: ClaudeRateLimitAccountsState }>(
    'accounts.list',
    { refreshUsage: false }
  )
  const account = result.claude.accounts.find((entry) => entry.id === id)
  if (!account) {
    throw new RuntimeClientError('invalid_argument', `No managed Claude account "${name.trim()}".`)
  }
  return account
}

/** The browser picks the login, so an entry can come back as someone else. */
export function warnOfChangedLogin(
  before: ClaudeManagedAccountSummary,
  after: ClaudeRateLimitAccountsState
): void {
  const now = after.accounts.find(({ id }) => id === before.id)
  if (now && now.email !== before.email) {
    console.warn(
      `[account] This entry was ${before.email} and is now ${now.email}. Run \`orca account reauth\` again if that is not the login you meant.`
    )
  }
}
