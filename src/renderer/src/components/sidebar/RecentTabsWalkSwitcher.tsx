import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { History } from 'lucide-react'
import { useAppStore } from '@/store'
import { translate } from '@/i18n/i18n'
import { cn } from '@/lib/class-names'
import { addAppKeyListener, removeAppKeyListener } from '@/lib/keyboard/app-keyboard-router'
import { readCurrentTabLocation } from '@/lib/last-tab-toggle'
import { getShortcutPlatform } from '@/lib/keyboard/shortcut-platform'
import { describeTab, openTabShortcut } from '@/lib/tab-shortcut-resolution'
import { readTabShortcuts, type TabShortcut } from '@/lib/tab-shortcuts-store'
import { readRecentTabsConfig, visibleRecentTabCount } from '@/lib/recent-tabs-config'
import { resumeRecentTabWalk, stepRecentTabWalk, type RecentTabWalk } from '@/lib/recent-tab-walk'
import { keybindingMatchesAction } from '../../../../shared/keybindings/matching'
import {
  TAB_SHORTCUT_ROW_CLASS,
  TabShortcutRowLabel,
  useLiveTabShortcut
} from './TabShortcutRowLabel'

function consumeKeyboardEvent(event: KeyboardEvent): void {
  event.preventDefault()
  event.stopPropagation()
}

/** The rows the sidebar's Recent tabs list shows before any Show more click. */
function readShownRecents(): TabShortcut[] {
  const { recents } = readTabShortcuts()
  return recents.slice(0, visibleRecentTabCount(readRecentTabsConfig(), recents.length, 0).visible)
}

function isOpenTab(row: TabShortcut): boolean {
  return describeTab(useAppStore.getState(), row.worktreeId, row.tabId) !== null
}

function RecentTabsWalkRow({
  shortcut,
  selected
}: {
  shortcut: TabShortcut
  selected: boolean
}): React.JSX.Element {
  const live = useLiveTabShortcut(shortcut)
  const rowRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (selected) {
      rowRef.current?.scrollIntoView({ block: 'nearest' })
    }
  }, [selected])
  return (
    <div
      ref={rowRef}
      role="option"
      aria-selected={selected}
      data-favorite-tab-active={selected ? '' : undefined}
      className={cn(TAB_SHORTCUT_ROW_CLASS, !live && 'opacity-50')}
    >
      <TabShortcutRowLabel shown={live ?? shortcut} />
    </div>
  )
}

/**
 * Alt+R / Alt+Shift+R (tab.cycleRecent and its backward twin): hold the modifiers and tap to walk
 * the sidebar's Recent tabs list; releasing opens the ringed row. Same feel as the favorites
 * switcher, except the list is frozen for the whole walk (see recent-tab-walk.ts).
 */
export default function RecentTabsWalkSwitcher(): React.JSX.Element | null {
  const [walk, setWalk] = useState<RecentTabWalk | null>(null)
  const walkRef = useRef<RecentTabWalk | null>(null)
  // The walk the last release finished: a press while still on its tab carries on from there.
  const landedRef = useRef<RecentTabWalk | null>(null)

  const setWalkState = useCallback((next: RecentTabWalk | null): void => {
    walkRef.current = next
    setWalk(next)
  }, [])

  const advance = useCallback(
    (direction: 1 | -1): void => {
      const current = readCurrentTabLocation(useAppStore.getState())
      const from =
        walkRef.current ?? resumeRecentTabWalk(landedRef.current, readShownRecents(), current)
      setWalkState(stepRecentTabWalk(from, current, direction, isOpenTab))
    },
    [setWalkState]
  )

  const cancel = useCallback((): void => setWalkState(null), [setWalkState])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      const { keybindings } = useAppStore.getState()
      const platform = getShortcutPlatform()
      const direction = keybindingMatchesAction('tab.cycleRecent', event, platform, keybindings)
        ? 1
        : keybindingMatchesAction('tab.cycleRecentBackward', event, platform, keybindings)
          ? -1
          : null
      if (direction !== null) {
        consumeKeyboardEvent(event)
        if (!event.repeat) {
          advance(direction)
        }
        return
      }
      if (walkRef.current && event.key === 'Escape') {
        consumeKeyboardEvent(event)
        cancel()
      }
    }
    const onKeyUp = (event: KeyboardEvent): void => {
      const current = walkRef.current
      // Any rebinding works: the choice lands once every modifier is up, in whatever order.
      if (!current || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) {
        return
      }
      consumeKeyboardEvent(event)
      setWalkState(null)
      const selected = current.rows[current.index]
      if (selected) {
        landedRef.current = current
        openTabShortcut(selected)
      }
    }
    addAppKeyListener('keydown', onKeyDown)
    addAppKeyListener('keyup', onKeyUp)
    window.addEventListener('blur', cancel)
    return () => {
      removeAppKeyListener('keydown', onKeyDown)
      removeAppKeyListener('keyup', onKeyUp)
      window.removeEventListener('blur', cancel)
    }
  }, [advance, cancel, setWalkState])

  if (!walk) {
    return null
  }

  const title = translate('auto.components.tabShortcuts.recents', 'Recent tabs')
  return createPortal(
    <div className="pointer-events-none fixed inset-0 z-[100] flex items-start justify-center pt-[12vh]">
      <div
        role="listbox"
        aria-label={title}
        className="w-[min(22.5rem,calc(100vw-3rem))] overflow-hidden rounded-lg border border-border bg-worktree-sidebar p-2 text-worktree-sidebar-foreground shadow-floating"
      >
        <div className="flex items-center gap-1 px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-worktree-sidebar-foreground/50">
          <History className="size-3" />
          <span className="flex-1">{title}</span>
          <span className="font-normal normal-case">{walk.rows.length || ''}</span>
        </div>
        {walk.rows.length === 0 ? (
          <div className="px-2 py-1 text-[11px] text-worktree-sidebar-foreground/40">
            {translate('auto.components.tabShortcuts.noRecents', 'Tabs you visit appear here.')}
          </div>
        ) : null}
        <div className="flex max-h-[70vh] flex-col gap-px overflow-y-auto scrollbar-sleek">
          {walk.rows.map((row, index) => (
            <RecentTabsWalkRow
              key={`${row.worktreeId}:${row.tabId}`}
              shortcut={row}
              selected={index === walk.index}
            />
          ))}
        </div>
      </div>
    </div>,
    document.body
  )
}
