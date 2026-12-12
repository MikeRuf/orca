import { useEffect } from 'react'
// Session History is a virtualized list: a row far from the scroll position has no DOM node, so a
// link or mark cannot find it by selector. The mounted list registers a reveal function here that
// scrolls its virtualizer to the session; null means no list is mounted.
type HistoryReveal = (sessionId: string) => boolean

let reveal: HistoryReveal | null = null

export function registerHistoryReveal(fn: HistoryReveal): () => void {
  reveal = fn
  return () => {
    if (reveal === fn) {
      reveal = null
    }
  }
}

/** True when the list holds the session and scrolled to it, false when it does not, null with no list. */
export function revealHistorySession(sessionId: string): boolean | null {
  return reveal ? reveal(sessionId) : null
}

/** Lets automation scroll the mounted Session History list to a session that has no row in the DOM. */
export function useUiAutomationHistoryReveal(
  rows: readonly { type: string; session?: { id: string } }[],
  scrollToIndex: (index: number) => void
): void {
  useEffect(
    () =>
      registerHistoryReveal((sessionId) => {
        const index = rows.findIndex((row) => row.session?.id === sessionId)
        if (index === -1) {
          return false
        }
        scrollToIndex(index)
        return true
      }),
    [rows, scrollToIndex]
  )
}
