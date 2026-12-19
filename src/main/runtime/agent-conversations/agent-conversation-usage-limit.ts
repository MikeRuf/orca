import { randomUUID } from 'node:crypto'
import { withTimeout } from '../../../shared/concurrency/promise-timeout-fallback'
import type { AgentSessionUsageLimit } from '../../../shared/agent-session/failures/agent-session-usage-limit'
import type { AgentSessionRecord } from '../../../shared/agent-session/lifecycle/agent-session-record'
import type { StructuredAgentSessionHost } from '../../native-chat/agent-session-wire/host/structured-agent-session-host'
import {
  readSavedUsageLimitCut,
  type HostUsageLimitCut
} from '../../native-chat/agent-session-wire/recovery/structured-agent-session-usage-limit-chain'

type LimitHost = Pick<StructuredAgentSessionHost, 'deps' | 'subscribeTurnCompletions'>

// A limited account refuses within milliseconds of the turn's start.
const REFUSAL_WATCH_MS = 2_000

const readCut = (host: LimitHost, sessionId: string): Promise<HostUsageLimitCut | null> =>
  readSavedUsageLimitCut(host.deps.journalDatabase, sessionId).catch(() => null)

const limitOf = ({ window, resetsAt }: HostUsageLimitCut): AgentSessionUsageLimit => ({
  ...(window ? { window } : {}),
  ...(resetsAt !== undefined ? { resetsAt } : {})
})

/** The limit that ended each chat's latest turn, opening no chat. The saved outcome picks the few
 *  chats whose journal is worth a read. */
export async function readChatUsageLimits(
  host: LimitHost | null,
  records: readonly (Pick<AgentSessionRecord, 'sessionId' | 'lastTurn'> | null | undefined)[]
): Promise<Map<string, AgentSessionUsageLimit>> {
  const limits = new Map<string, AgentSessionUsageLimit>()
  if (!host) {
    return limits
  }
  await Promise.all(
    records.map(async (record) => {
      if (record?.lastTurn?.outcome !== 'failure') {
        return
      }
      const cut = await readCut(host, record.sessionId)
      if (cut) {
        limits.set(record.sessionId, limitOf(cut))
      }
    })
  )
  return limits
}

/** Started before a send: `refusal` then waits briefly for the turn it started to be refused at a
 *  usage limit, and answers null for a turn still running, or one that ended any other way. */
export async function watchUsageLimitRefusal(host: LimitHost, sessionId: string) {
  const before = (await readCut(host, sessionId))?.turnItemId
  let ended = (): void => undefined
  const turnEnded = new Promise<void>((resolve) => {
    ended = resolve
  })
  const stop = host.subscribeTurnCompletions({
    id: `agent-send-limit:${randomUUID()}`,
    emit: (event) => {
      if (event.type === 'completion' && event.completion.sessionId === sessionId) {
        ended()
      }
    }
  })
  return {
    stop,
    refusal: async (): Promise<AgentSessionUsageLimit | null> => {
      await withTimeout(turnEnded, REFUSAL_WATCH_MS, undefined)
      const cut = await readCut(host, sessionId)
      return cut && cut.turnItemId !== before ? limitOf(cut) : null
    }
  }
}
