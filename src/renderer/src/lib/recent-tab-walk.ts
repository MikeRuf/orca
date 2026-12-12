import type { TabShortcut } from './tab-shortcuts-store'

type TabRef = Pick<TabShortcut, 'worktreeId' | 'tabId'>

/**
 * One Alt+R walk through the Recent tabs list. The list is frozen when the walk starts: opening a
 * tab moves it to the top of Recent, and walking the live list would only ever swap the top two.
 */
export type RecentTabWalk = {
  rows: TabShortcut[]
  /** The row a release opens (or opened); -1 when no row can be opened. */
  index: number
}

function sameTab(a: TabRef | null | undefined, b: TabRef | null | undefined): boolean {
  return !!a && !!b && a.worktreeId === b.worktreeId && a.tabId === b.tabId
}

/** Next row in `direction` that `canOpen` accepts, wrapping; -1 when none does. */
export function nextOpenableIndex(
  rows: TabShortcut[],
  from: number,
  direction: 1 | -1,
  canOpen: (row: TabShortcut) => boolean
): number {
  const count = rows.length
  // From no row (-1), forward starts at row 0 and backward at the last row.
  const origin = from < 0 ? (direction > 0 ? -1 : count) : from
  for (let step = 1; step <= count; step++) {
    const index = (((origin + direction * step) % count) + count) % count
    if (canOpen(rows[index])) {
      return index
    }
  }
  return -1
}

/**
 * Where a press of tab.cycleRecent (or its backward twin) starts, when the switcher is not already
 * up. `landed` is the walk the last release finished. It carries on while the shown tab is still
 * the one that walk opened, so separate presses keep walking down the list. Anything else (the
 * first press, or the user reached another tab some other way) starts fresh from the current
 * Recent list at the shown tab's row, which is normally row 0.
 */
export function resumeRecentTabWalk(
  landed: RecentTabWalk | null,
  recents: TabShortcut[],
  current: TabRef | null
): RecentTabWalk {
  if (landed && landed.index >= 0 && sameTab(landed.rows[landed.index], current)) {
    return landed
  }
  return {
    rows: recents,
    index: recents.findIndex((row) => sameTab(row, current))
  }
}

/** One tap: the next row in `direction` (1 is older), skipping the shown tab and closed tabs. */
export function stepRecentTabWalk(
  walk: RecentTabWalk,
  current: TabRef | null,
  direction: 1 | -1,
  canOpen: (row: TabShortcut) => boolean
): RecentTabWalk {
  // Landing on the shown tab would look like a dead key.
  const index = nextOpenableIndex(
    walk.rows,
    walk.index,
    direction,
    (row) => !sameTab(row, current) && canOpen(row)
  )
  return { rows: walk.rows, index }
}
