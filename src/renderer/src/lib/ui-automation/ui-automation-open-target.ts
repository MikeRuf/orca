// Takes this window to a UI target: the workspace, tab, chat, Session History entry or Settings row a
// link or `orca ui open` names. Each result says whether the target was found, so callers never guess.
import { useAppStore } from '@/store/index'
import { activateAndRevealWorkspace } from '@/lib/workspace/activation/worktree-activation'
import { activateStructuredAgentSessionTabBySessionId } from '@/lib/agent-session/structured-agent-session-link-activation'
import { activateWorkspaceTabPaletteResult } from '@/lib/workspace/search/tabs/workspace-tab-palette-activation'
import { isSettingsNavigationTarget } from '@/components/settings/navigation/settings-navigation-types'
import { getSettingsTitleTargetId } from '@/components/settings/section-layout/settings-target-highlight'
import { getSettingsScrollTarget } from '@/components/settings/navigation/settings-navigation-foundations'
import type { UiTarget } from '../../../../shared/ui-automation/ui-automation-targets'
import { historyRowId, revealHistorySession } from './ui-automation-history-reveal'

export type UiOpenResult = { found: boolean; detail?: string }

const SETTLE_TIMEOUT_MS = 3000

/** Resolves with the element once present, or null when the wait runs out. */
export function waitForUiElement(
  find: () => HTMLElement | null,
  timeoutMs = SETTLE_TIMEOUT_MS
): Promise<HTMLElement | null> {
  const start = performance.now()
  return new Promise((resolve) => {
    const poll = (): void => {
      const element = find()
      if (element) {
        resolve(element)
      } else if (performance.now() - start >= timeoutMs) {
        resolve(null)
      } else {
        window.setTimeout(poll, 50)
      }
    }
    poll()
  })
}

function workspaceHostId(worktreeId: string) {
  return useAppStore.getState().getKnownWorktreeById(worktreeId)?.hostId
}

function openWorkspace(worktreeId: string): UiOpenResult {
  const hostId = workspaceHostId(worktreeId)
  if (!hostId && !useAppStore.getState().getKnownWorktreeById(worktreeId)) {
    return { found: false, detail: 'workspace_not_found' }
  }
  const switched = hostId
    ? activateAndRevealWorkspace(worktreeId, { executionHostId: hostId })
    : activateAndRevealWorkspace(worktreeId)
  return switched === false ? { found: true, detail: 'blocked' } : { found: true }
}

function openTab(tabId: string): UiOpenResult {
  const { unifiedTabsByWorktree } = useAppStore.getState()
  for (const [worktreeId, tabs] of Object.entries(unifiedTabsByWorktree)) {
    const tab = tabs.find((candidate) => candidate.id === tabId)
    if (!tab) {
      continue
    }
    if (tab.contentType === 'browser' || tab.contentType === 'simulator') {
      // The palette activator covers editor, terminal and chat tabs only; these take the store's own
      // activation once their workspace is showing.
      if (!activateAndRevealWorkspace(worktreeId)) {
        return { found: true, detail: 'blocked' }
      }
      useAppStore.getState().activateTab(tab.id, { worktreeId })
      return { found: true }
    }
    const outcome = activateWorkspaceTabPaletteResult({
      worktreeId,
      tabId: tab.id,
      groupId: tab.groupId,
      entityId: tab.entityId,
      contentType: tab.contentType
    })
    return outcome.status === 'activated'
      ? { found: true }
      : { found: true, detail: outcome.status === 'failed' ? outcome.reason : 'blocked' }
  }
  return { found: false, detail: 'tab_not_open' }
}

export function historyRow(sessionId: string): HTMLElement | null {
  const rowId = historyRowId(sessionId) ?? sessionId
  return document.querySelector<HTMLElement>(`[data-ai-vault-session-id="${CSS.escape(rowId)}"]`)
}

async function openHistory(sessionId: string): Promise<UiOpenResult> {
  const state = useAppStore.getState()
  // The Settings page replaces the layout that holds the right panel, so leave it first.
  if (state.activeView === 'settings') {
    state.closeSettingsPage()
  }
  state.setRightSidebarOpen(true)
  state.setRightSidebarTab('vault')
  // The list is virtualized: ask it to scroll to the session first, once it has mounted.
  const reveal: { listed: boolean | null } = { listed: null }
  await waitForUiElement(() => {
    reveal.listed = revealHistorySession(sessionId)
    return reveal.listed === null ? null : document.body
  })
  const row = await waitForUiElement(() => historyRow(sessionId), reveal.listed ? 3000 : 500)
  if (!row) {
    const detail = reveal.listed === false ? 'session_not_listed' : 'history_not_shown'
    return { found: false, detail }
  }
  row.scrollIntoView({ block: 'nearest' })
  return { found: true }
}

async function openSettings(
  target: Extract<UiTarget, { kind: 'settings' }>
): Promise<UiOpenResult> {
  const sectionId =
    target.section ?? (target.find ? getSettingsTitleTargetId(target.find) : undefined)
  const navigation = { pane: target.pane, repoId: null, ...(sectionId ? { sectionId } : {}) }
  if (!isSettingsNavigationTarget(navigation)) {
    return { found: false, detail: 'unknown_settings_pane' }
  }
  const { openSettingsTarget, openSettingsPage } = useAppStore.getState()
  openSettingsTarget(navigation)
  openSettingsPage()
  if (!sectionId) {
    return { found: true }
  }
  // The Settings page scrolls and highlights the row itself; this only confirms it exists.
  const row = await waitForUiElement(() => getSettingsScrollTarget(sectionId, document.body))
  return row ? { found: true } : { found: false, detail: 'settings_row_not_found' }
}

export async function openUiTarget(target: UiTarget): Promise<UiOpenResult> {
  switch (target.kind) {
    case 'chat':
      return activateStructuredAgentSessionTabBySessionId(target.sessionId)
        ? { found: true }
        : { found: false, detail: 'chat_not_open' }
    case 'workspace':
      return openWorkspace(target.worktreeId)
    case 'tab':
      return openTab(target.tabId)
    case 'history':
      return openHistory(target.sessionId)
    case 'settings':
      return openSettings(target)
    case 'css': {
      const element = await waitForUiElement(() =>
        document.querySelector<HTMLElement>(target.selector)
      )
      element?.scrollIntoView({ block: 'center' })
      return element ? { found: true } : { found: false, detail: 'selector_not_found' }
    }
  }
}
