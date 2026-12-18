import type { HandlerContext } from '../dispatch/dispatch'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'
import {
  CLAUDE_SYSTEM_ACCOUNT_ID,
  type ClaudeSwitchAllResult
} from '../../shared/claude-accounts-overview'
import { claudeAccounts, readAgentFlag, resolveSavedAccountId } from './account-selection'

/**
 * `orca account switch-all`: moves the Claude selection, every project account and every chat
 * switched in its composer onto one account. With `--from`, only what was on that account.
 */
export async function switchAllClaudeAccounts(ctx: HandlerContext): Promise<void> {
  const agent = readAgentFlag(ctx)
  if (agent !== 'claude') {
    throw new RuntimeClientError('invalid_argument', 'switch-all supports --agent claude only.')
  }
  const to = ctx.flags.get('to')
  if (typeof to !== 'string' || !to.trim()) {
    throw new RuntimeClientError(
      'invalid_argument',
      'Use --to <id|email|label> from `orca account list`.'
    )
  }
  const from = ctx.flags.get('from')
  const provider = claudeAccounts(ctx)
  const choices = await provider.choices()
  const accountId = resolveSavedAccountId(provider.label, choices, to.trim())
  const fromAccountId =
    typeof from === 'string' && from.trim()
      ? from.trim() === 'system'
        ? CLAUDE_SYSTEM_ACCOUNT_ID
        : resolveSavedAccountId(provider.label, choices, from.trim())
      : undefined
  const response = await ctx.client.call<ClaudeSwitchAllResult>('accounts.claudeSwitchAll', {
    accountId,
    ...(fromAccountId ? { fromAccountId } : {})
  })
  if (response.result.status === 'refused') {
    throw new RuntimeClientError(
      'invalid_argument',
      response.result.reason === 'signedOut'
        ? `That ${provider.label} account is signed out; sign it in again first.`
        : `No managed ${provider.label} account "${to}".`
    )
  }
  printResult(response, ctx.json, (result) =>
    result.status === 'switched'
      ? [
          `Claude: everything now on ${to.trim()}.`,
          `  Selection: ${result.selectionChanged ? 'moved' : 'already there'}`,
          `  Projects moved: ${result.projects}`,
          `  Chats moved: ${result.chats}`,
          'Chats that follow the selection switch on their next send, once their turn is done.'
        ].join('\n')
      : ''
  )
}
