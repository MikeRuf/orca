import { useEffect } from 'react'
// Session History is a virtualized list: a row far from the scroll position has no DOM node, so a
// link or mark cannot find it by selector. The mounted list registers its rows here so automation can
// scroll its virtualizer to a session; null means no list is mounted.

type HistoryRow = {
  type: string
  session?: { id: string; sessionId: string; structuredSession?: { sessionId: string } }
}

type HistoryList = { rows: readonly HistoryRow[]; scrollToIndex: (index: number) => void }

let list: HistoryList | null = null

// A history target may name the vault entry (session.id), the agent's own session id (Claude's, which
// CLAUDE_CODE_SESSION_ID holds) or the Orca chat id (ORCA_AGENT_SESSION_ID); agents know the last two.
function rowIndex(rows: readonly HistoryRow[], id: string): number {
  return rows.findIndex(
    (row) =>
      row.session !== undefined &&
      (row.session.id === id ||
        row.session.sessionId === id ||
        row.session.structuredSession?.sessionId === id)
  )
}

/** The id a row carries in data-ai-vault-session-id, for any of a session's ids, or null when not listed. */
export function historyRowId(id: string): string | null {
  const index = list ? rowIndex(list.rows, id) : -1
  // AiVaultVirtualRow writes session.sessionId into data-ai-vault-session-id, not session.id.
  return index === -1 ? null : (list?.rows[index]?.session?.sessionId ?? null)
}

/** True when the list holds the session and scrolled to it, false when it does not, null with no list. */
export function revealHistorySession(id: string): boolean | null {
  if (!list) {
    return null
  }
  const index = rowIndex(list.rows, id)
  if (index === -1) {
    return false
  }
  list.scrollToIndex(index)
  return true
}

/** Lets automation scroll the mounted Session History list to a session that has no row in the DOM. */
export function useUiAutomationHistoryReveal(
  rows: readonly HistoryRow[],
  scrollToIndex: (index: number) => void
): void {
  useEffect(() => {
    const mine: HistoryList = { rows, scrollToIndex }
    list = mine
    return () => {
      if (list === mine) {
        list = null
      }
    }
  }, [rows, scrollToIndex])
}
