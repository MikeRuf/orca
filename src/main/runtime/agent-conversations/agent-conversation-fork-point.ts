import type { AgentSessionLatestTurn } from '../../../shared/agent-session/agent-session-wire'
import { isAgentSessionContextClear } from '../../../shared/agent-session/conversation-context/agent-session-context-clear'
import { isRootAgentJournalItem } from '../../../shared/agent-session/journal/agent-session-journal-producer'
import type { AgentJournalRenderItem } from '../../../shared/agent-session/journal/agent-session-journal-types'

export type AgentForkPoint = { itemId: string; text: string }

const PREVIEW_LENGTH = 200

/** The responses a fork can end with, newest first, one per turn: the chat's own agent's finished
 *  turns still in its context. The running turn is left out, which is the turn that holds an open
 *  question or permission prompt, so the first entry is "just before the open question". */
export function agentForkPoints(
  items: readonly AgentJournalRenderItem[],
  latestTurn: AgentSessionLatestTurn | null | undefined
): AgentForkPoint[] {
  const runningTurn = latestTurn?.turn.state === 'running' ? latestTurn.itemId : undefined
  const points: AgentForkPoint[] = []
  const seenTurns = new Set<string>()
  for (const item of items.toReversed()) {
    // Rows above a /clear are no longer in the agent's context.
    if (isAgentSessionContextClear(item.body)) {
      break
    }
    if (
      item.body.kind !== 'message' ||
      item.body.role !== 'assistant' ||
      !isRootAgentJournalItem(item)
    ) {
      continue
    }
    const turn = item.turnScope?.kind === 'turn' ? item.turnScope.turnItemId : item.itemId
    if (turn === runningTurn || seenTurns.has(turn)) {
      continue
    }
    const text = item.body.blocks
      .flatMap((block) => (block.type === 'text' ? [block.text] : []))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim()
    // A turn's reasoning row can be its newest; the cut is shown by words the person read.
    if (!text && item.body.state !== undefined) {
      continue
    }
    seenTurns.add(turn)
    points.push({ itemId: item.itemId, text: text.slice(0, PREVIEW_LENGTH) })
  }
  return points
}
