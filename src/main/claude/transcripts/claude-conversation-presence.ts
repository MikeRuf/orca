import { existsSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { AgentSessionConversationView } from '../../../shared/agent-session/lifecycle/leases/agent-session-conversation-view'

/** Whether a chat's saved Claude conversation is on disk: `missing` means Claude would answer
 *  "No conversation found" on the next start, so the chat can never take another turn. */
export type ClaudeConversationPresence = 'present' | 'missing' | 'unknown'

// Claude writes the transcript a moment after it reports the session id; a younger handle is
// never called missing.
const FRESH_HANDLE_GRACE_MS = 120_000
// `agent list` asks for every open chat; a found transcript is not looked for again this soon.
const PRESENT_CACHE_MS = 60_000
const presentUntil = new Map<string, number>()

type PresenceFacts = Pick<
  AgentSessionConversationView,
  'provider' | 'location' | 'providerHandleChain' | 'accountHome' | 'launchedAccount'
>

/** Looks in every home the chat was recorded or launched with, since a profile change between the
 *  two must not read as a lost conversation. Only this machine's own files are checked: a chat
 *  run in WSL from Windows, or on a remote host, is `unknown`, never `missing`. */
export function claudeConversationPresence(
  record: PresenceFacts,
  now = Date.now()
): ClaudeConversationPresence {
  if (record.provider !== 'claude') {
    return 'unknown'
  }
  if (record.location.executionHostId !== 'local' || record.location.wslDistro) {
    return 'unknown'
  }
  const last = record.providerHandleChain.at(-1)
  // Decoded handles name the conversation `nativeId`; the stored form spells it `sessionId`.
  const handle = last?.handle as { nativeId?: unknown; sessionId?: unknown } | undefined
  const id = handle?.nativeId ?? handle?.sessionId
  const sessionId = typeof id === 'string' && id ? id : null
  if (!last || !sessionId || now - last.observedAt < FRESH_HANDLE_GRACE_MS) {
    return 'unknown'
  }
  const homes = new Set<string>()
  for (const home of [record.launchedAccount?.accountHome, record.accountHome]) {
    const path = home && 'path' in home ? (home as { path?: unknown }).path : undefined
    if (typeof path === 'string' && path) {
      homes.add(path)
    }
  }
  if (homes.size === 0) {
    homes.add(join(homedir(), '.claude'))
  }
  const cacheKey = `${[...homes].join('\0')}\0${sessionId}`
  if ((presentUntil.get(cacheKey) ?? 0) > now) {
    return 'present'
  }
  let looked = false
  for (const home of homes) {
    const projects = join(home, 'projects')
    let directories: string[]
    try {
      directories = readdirSync(projects)
    } catch {
      continue
    }
    looked = true
    for (const directory of directories) {
      if (existsSync(join(projects, directory, `${sessionId}.jsonl`))) {
        presentUntil.set(cacheKey, now + PRESENT_CACHE_MS)
        return 'present'
      }
    }
  }
  // No readable projects folder at all is not proof of loss.
  return looked ? 'missing' : 'unknown'
}

/** The words every refusal and listing uses for a chat whose conversation is gone. */
export function missingConversationMessage(orcaSessionId: string): string {
  return `Agent ${orcaSessionId}'s saved Claude conversation is gone from disk (Claude Code deletes transcripts after cleanupPeriodDays, 30 by default), so the chat cannot take another turn, and \`orca agent fork\` cannot copy it either. Orca's own record of it is still readable: \`orca agent read ${orcaSessionId}\`. Start a new chat and give it what it needs from there.`
}
