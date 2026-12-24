import type { ClaudeSwitchAllResult } from '../../../../../shared/claude-accounts-overview'
import { ClaudeSwitchAllParams } from '../../../../../shared/rpc-contract/accounts/accounts-params'
import { getClaudeProfileRouter } from '../../../../claude-accounts/profiles/routing/claude-profile-installed-router'
import {
  listChatClaudeAccountIds,
  setChatClaudeAccountId
} from '../../../../claude-accounts/chat-account/claude-chat-account-overrides'
import { planClaudeSwitchAll } from '../../../../claude-accounts/chat-account/claude-switch-all'
import { defineMethod } from '../../core'

// Why one call: when an account runs out, any agent still on a working one must be able to move
// every chat at once (`orca account switch-all`), and the accounts panel offers the same.
export const CLAUDE_SWITCH_ALL_METHOD = defineMethod({
  name: 'accounts.claudeSwitchAll',
  permission: 'accounts-admin',
  requires: ['accounts'],
  params: ClaudeSwitchAllParams,
  handler: async ({ accountId, fromAccountId }, { runtime }): Promise<ClaudeSwitchAllResult> => {
    const router = getClaudeProfileRouter()
    if (!router?.savedAccount(accountId)) {
      return { status: 'refused', reason: 'unknownAccount' }
    }
    if (!router.accountLogin(accountId)) {
      return { status: 'refused', reason: 'signedOut' }
    }
    const store = runtime.requireStore()
    const snapshot = await runtime.getAccountsSnapshot()
    const repos = store.getRepos()
    const plan = planClaudeSwitchAll({
      to: accountId,
      from: fromAccountId,
      selectedId: snapshot.claude.activeAccountId,
      repos,
      chatAccountIds: listChatClaudeAccountIds()
    })
    // Chats move on their next send: the pre-send check retires an agent once it owes no work.
    for (const sessionId of plan.sessionIds) {
      setChatClaudeAccountId(sessionId, accountId)
    }
    // Why the runtime path: it tells every window the project changed. Its update type omits
    // claudeAccountId, but the store sanitizes and saves it, as `repo.update` relies on too.
    const updates = { claudeAccountId: accountId } as Parameters<typeof runtime.updateRepo>[1]
    for (const repo of repos.filter(({ id }) => plan.repoIds.includes(id))) {
      await runtime
        .updateRepo(`id:${repo.id}`, updates)
        .catch(() => store.updateRepo(repo, { claudeAccountId: accountId }))
    }
    if (plan.select) {
      await runtime.selectClaudeAccount(accountId, {})
    }
    return {
      status: 'switched',
      accountId,
      selectionChanged: plan.select,
      projects: plan.repoIds.length,
      chats: plan.sessionIds.length
    }
  }
})
