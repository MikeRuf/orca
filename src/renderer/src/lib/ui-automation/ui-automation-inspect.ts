// What this window shows right now, in ids an agent can pass back to `orca ui open` and
// `orca ui highlight`: the workspace, its tab groups and tabs, the right panel and Settings.
import { useAppStore } from '@/store/index'
import { formatOrcaUiLink } from '../../../../shared/ui-automation/ui-automation-targets'
import { countUiMarks } from './ui-automation-marks'

const MAX_TABS = 100

function tabTarget(tab: { id: string; contentType: string; entityId: string }): string {
  return tab.contentType === 'agent-session' ? `chat:${tab.entityId}` : `tab:${tab.id}`
}

export function inspectUi(): Record<string, unknown> {
  const state = useAppStore.getState()
  const worktreeId = state.activeWorktreeId
  const worktree = worktreeId ? state.getKnownWorktreeById(worktreeId) : undefined
  const tabs = worktreeId ? (state.unifiedTabsByWorktree[worktreeId] ?? []) : []
  const groups = worktreeId ? (state.groupsByWorktree[worktreeId] ?? []) : []
  const activeGroupId = worktreeId ? state.activeGroupIdByWorktree[worktreeId] : undefined
  const shownTabIds = new Set(groups.map((group) => group.activeTabId).filter(Boolean))
  const activeTabId = groups.find((group) => group.id === activeGroupId)?.activeTabId ?? null
  return {
    view: state.activeView,
    workspace: worktreeId
      ? {
          id: worktreeId,
          name: worktree && 'displayName' in worktree ? worktree.displayName : null,
          link: formatOrcaUiLink({ kind: 'workspace', worktreeId })
        }
      : null,
    tabs: tabs.slice(0, MAX_TABS).map((tab) => ({
      id: tab.id,
      type: tab.contentType,
      label: tab.customLabel ?? tab.label,
      target: tabTarget(tab),
      ...(tab.id === activeTabId ? { active: true } : {}),
      ...(shownTabIds.has(tab.id) ? { shown: true } : {})
    })),
    tabsTruncated: tabs.length > MAX_TABS,
    rightPanel: state.rightSidebarOpen ? state.rightSidebarTab : null,
    marks: countUiMarks()
  }
}
