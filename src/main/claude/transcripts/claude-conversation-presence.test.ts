import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { decodePersistedAgentSessionRecord } from '../../../shared/agent-session/lifecycle/records/agent-session-record-stored-form'
import { agentSessionConversationView } from '../../../shared/agent-session/lifecycle/leases/agent-session-conversation-view'
import { claudeConversationPresence } from './claude-conversation-presence'

const NOW = 1_800_000_000_000
const SID = '969937cf-0959-4ac8-abb8-537d254cf49c'
const homes: string[] = []

function home(withTranscript: boolean): string {
  const dir = mkdtempSync(join(tmpdir(), 'presence-'))
  homes.push(dir)
  mkdirSync(join(dir, 'projects', '-home-mike-projects-common'), { recursive: true })
  if (withTranscript) {
    writeFileSync(join(dir, 'projects', '-home-mike-projects-common', `${SID}.jsonl`), '{}\n')
  }
  return dir
}

function record(over: Record<string, unknown> = {}) {
  return {
    provider: 'claude',
    location: {
      executionHostId: 'local',
      wslDistro: null,
      workspaceId: 'w',
      workspaceKind: 'git-worktree'
    },
    providerHandleChain: [
      {
        linkId: 'l',
        handle: { provider: 'claude', sessionId: SID },
        origin: 'observed',
        mintedAtFence: 1,
        observedAt: NOW - 86_400_000
      }
    ],
    accountHome: { variable: 'CLAUDE_CONFIG_DIR', path: home(false) },
    ...over
  } as unknown as Parameters<typeof claudeConversationPresence>[0]
}

afterEach(() => {
  for (const dir of homes.splice(0)) {
    rmSync(dir, { recursive: true, force: true })
  }
})

describe('claudeConversationPresence', () => {
  it('reads the record as the server holds it: decoded, where the id is nativeId', () => {
    // The stored form of the record for common, the chat that lost its transcript on 2026-12-16.
    const stored = {
      schemaVersion: 1,
      sessionId: 'claude_06bbe8be_75e3_4f6e_80ca_efd726669032',
      location: { executionHostId: 'local', wslDistro: null, workspaceId: 'w::/x', workspaceKind: 'git-worktree' },
      provider: 'claude',
      accountHome: { variable: 'CLAUDE_CONFIG_DIR', path: home(false) },
      createdAt: 1,
      updatedAt: 1,
      providerHandleChain: [
        {
          linkId: `claude-1-${SID}-3c7a1382-27ab-4c0f-80f8-e769f82396ce`,
          handle: { provider: 'claude', sessionId: SID, leafUuid: '3c7a1382-27ab-4c0f-80f8-e769f82396ce' },
          origin: 'created',
          mintedAtFence: 1,
          observedAt: NOW - 90_000_000
        },
        {
          linkId: `claude-14-${SID}-3c7a1382-27ab-4c0f-80f8-e769f82396ce`,
          handle: { provider: 'claude', sessionId: SID, leafUuid: '3c7a1382-27ab-4c0f-80f8-e769f82396ce' },
          origin: 'resumed',
          mintedAtFence: 14,
          observedAt: NOW - 86_400_000
        }
      ],
      lease: { claimStatus: 'released', runtimeFence: 14, ownerProcess: null, reservedSpawnToken: null, handoffStage: null }
    }
    const decoded = decodePersistedAgentSessionRecord(stored as never).record
    const view = agentSessionConversationView(decoded as never)
    expect(claudeConversationPresence(view as never, NOW)).toBe('missing')
  })

  it('calls a transcript absent from every home missing', () => {
    expect(claudeConversationPresence(record(), NOW)).toBe('missing')
  })

  it('finds the transcript in the launched home when the recorded home lacks it', () => {
    const launched = { fence: 2, accountHome: { variable: 'CLAUDE_CONFIG_DIR', path: home(true) } }
    expect(claudeConversationPresence(record({ launchedAccount: launched }), NOW)).toBe('present')
  })

  it('never calls a fresh handle missing', () => {
    const fresh = record()
    fresh.providerHandleChain[0] = { ...fresh.providerHandleChain[0], observedAt: NOW - 5_000 }
    expect(claudeConversationPresence(fresh, NOW)).toBe('unknown')
  })

  it('does not judge a WSL-hosted chat, another provider, or an unreadable home', () => {
    const base = record()
    expect(
      claudeConversationPresence({ ...base, location: { ...base.location, wslDistro: 'Ubuntu' } }, NOW)
    ).toBe('unknown')
    expect(claudeConversationPresence({ ...base, provider: 'codex' }, NOW)).toBe('unknown')
    expect(
      claudeConversationPresence(
        record({ accountHome: { variable: 'CLAUDE_CONFIG_DIR', path: '/nonexistent/home' } }),
        NOW
      )
    ).toBe('unknown')
  })
})
