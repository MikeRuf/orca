import { describe, expect, it } from 'vitest'
import { resumeRecentTabWalk, stepRecentTabWalk, type RecentTabWalk } from './recent-tab-walk'
import type { TabShortcut } from './tab-shortcuts-store'

function tab(name: string, worktreeId = 'wt-1'): TabShortcut {
  return {
    worktreeId,
    tabId: name,
    title: name,
    project: 'p',
    workspace: worktreeId
  }
}

const open = (): boolean => true
const names = (walk: RecentTabWalk): string => walk.rows[walk.index]?.tabId ?? '(none)'

// Recent tabs as recordRecentTab keeps them: newest first, the shown tab on top, across workspaces.
const A = tab('a', 'wt-1')
const B = tab('b', 'wt-2')
const C = tab('c', 'wt-3')
const D = tab('d', 'wt-1')
const recents = [A, B, C, D]

/** One press and release: where the release lands, and the Recent list after opening it. */
function pressAndRelease(
  landed: RecentTabWalk | null,
  list: TabShortcut[],
  direction: 1 | -1
): { landed: RecentTabWalk; list: TabShortcut[] } {
  const current = list[0]
  const walk = stepRecentTabWalk(
    resumeRecentTabWalk(landed, list, current),
    current,
    direction,
    open
  )
  const target = walk.rows[walk.index]
  // Opening a tab moves it to the top of Recent, as the real tracker does.
  return {
    landed: walk,
    list: [target, ...list.filter((row) => row !== target)]
  }
}

describe('recent tab walk', () => {
  it('Alt+R goes to the next older tab, Alt+Shift+R wraps to the oldest', () => {
    const start = resumeRecentTabWalk(null, recents, A)
    expect(names(stepRecentTabWalk(start, A, 1, open))).toBe('b')
    expect(names(stepRecentTabWalk(start, A, -1, open))).toBe('d')
  })

  it('taps while held walk older and back without opening anything', () => {
    let walk = resumeRecentTabWalk(null, recents, A)
    const seen: string[] = []
    for (const direction of [1, 1, 1, -1, -1] as const) {
      walk = stepRecentTabWalk(walk, A, direction, open)
      seen.push(names(walk))
    }
    expect(seen).toEqual(['b', 'c', 'd', 'c', 'b'])
  })

  it('wraps past the oldest row and skips the shown tab', () => {
    let walk = resumeRecentTabWalk(null, recents, A)
    const seen: string[] = []
    for (let i = 0; i < 4; i++) {
      walk = stepRecentTabWalk(walk, A, 1, open)
      seen.push(names(walk))
    }
    expect(seen).toEqual(['b', 'c', 'd', 'b'])
  })

  it('separate presses keep walking instead of bouncing between two tabs', () => {
    let state = { landed: null as RecentTabWalk | null, list: recents }
    const seen: string[] = []
    for (let i = 0; i < 4; i++) {
      state = pressAndRelease(state.landed, state.list, 1)
      seen.push(state.list[0].tabId)
    }
    // Without the frozen walk the second press would go back to a.
    expect(seen).toEqual(['b', 'c', 'd', 'a'])
  })

  it('separate backward presses walk the other way through the same frozen list', () => {
    let state = pressAndRelease(null, recents, 1)
    state = pressAndRelease(state.landed, state.list, 1)
    expect(state.list[0].tabId).toBe('c')
    state = pressAndRelease(state.landed, state.list, -1)
    expect(state.list[0].tabId).toBe('b')
  })

  it('starts fresh once the user reaches a tab some other way', () => {
    const first = pressAndRelease(null, recents, 1)
    expect(first.list[0].tabId).toBe('b')
    // The user clicks d: it becomes the newest tab, and the old walk no longer applies.
    const list = [D, ...first.list.filter((row) => row !== D)]
    const walk = resumeRecentTabWalk(first.landed, list, D)
    expect(walk.rows).toBe(list)
    expect(names(stepRecentTabWalk(walk, D, 1, open))).toBe('b')
  })

  it('starts at row 0 when the shown tab is not in the list', () => {
    const outside = tab('x', 'wt-9')
    const walk = resumeRecentTabWalk(null, recents, outside)
    expect(walk.index).toBe(-1)
    expect(names(stepRecentTabWalk(walk, outside, 1, open))).toBe('a')
    expect(names(stepRecentTabWalk(walk, outside, -1, open))).toBe('d')
  })

  it('skips closed tabs', () => {
    const walk = resumeRecentTabWalk(null, recents, A)
    const isOpen = (row: TabShortcut): boolean => row !== B
    expect(names(stepRecentTabWalk(walk, A, 1, isOpen))).toBe('c')
  })

  it('finds nothing when every other row is closed', () => {
    const walk = resumeRecentTabWalk(null, recents, A)
    expect(stepRecentTabWalk(walk, A, 1, () => false).index).toBe(-1)
    expect(stepRecentTabWalk(resumeRecentTabWalk(null, [], null), null, 1, open).index).toBe(-1)
  })
})
