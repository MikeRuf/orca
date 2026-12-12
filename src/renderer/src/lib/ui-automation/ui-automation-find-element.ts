// Finds the element on screen that stands for a UI target, so a mark can ring it. Each finder runs
// again whenever React replaces the node, which is why these are functions and not elements.
import { useAppStore } from '@/store/index'
import { getSettingsTitleTargetId } from '@/components/settings/section-layout/settings-target-highlight'
import { getSettingsScrollTarget } from '@/components/settings/navigation/settings-navigation-foundations'
import { historyRow } from './ui-automation-open-target'
import type { UiTarget } from '../../../../shared/ui-automation/ui-automation-targets'

function attr(name: string, value: string): string {
  return `[${name}="${CSS.escape(value)}"]`
}

function hasSize(element: HTMLElement): boolean {
  const rect = element.getBoundingClientRect()
  return rect.width > 0 && rect.height > 0
}

// A tab id can appear twice (the strip and an overflow copy); the visible one is the one Mike sees.
function firstShown(selector: string): HTMLElement | null {
  const all = [...document.querySelectorAll<HTMLElement>(selector)]
  return all.find(hasSize) ?? all[0] ?? null
}

function chatTabId(sessionId: string): string | null {
  for (const tabs of Object.values(useAppStore.getState().unifiedTabsByWorktree)) {
    const tab = tabs.find((t) => t.contentType === 'agent-session' && t.entityId === sessionId)
    if (tab) {
      return tab.id
    }
  }
  return null
}

export function uiTargetFinder(target: UiTarget): () => HTMLElement | null {
  switch (target.kind) {
    case 'workspace':
      // The tab-group panel carries data-worktree-id too; only the sidebar row has a row key.
      return () =>
        firstShown(`[data-worktree-row-key]${attr('data-worktree-id', target.worktreeId)}`)
    case 'tab':
      return () => firstShown(attr('data-tab-id', target.tabId))
    case 'chat':
      return () => {
        const tabId = chatTabId(target.sessionId)
        return tabId ? firstShown(attr('data-tab-id', tabId)) : null
      }
    case 'history':
      return () => historyRow(target.sessionId)
    case 'settings': {
      const sectionId =
        target.section ?? (target.find ? getSettingsTitleTargetId(target.find) : undefined)
      return () => (sectionId ? getSettingsScrollTarget(sectionId, document.body) : null)
    }
    case 'css':
      return () => firstShown(target.selector)
  }
}

/** Present and laid out; a node inside a hidden workspace or closed panel has no size. */
export function isShown(element: HTMLElement | null): element is HTMLElement {
  return element !== null && hasSize(element)
}
