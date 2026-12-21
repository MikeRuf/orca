import { describe, expect, it } from 'vitest'
import { structuredAgentSessionPermissionDescriptor } from '../../../../shared/agent-session/options/permissions/structured-agent-session-permission-option'
import { createStructuredAgentSessionOptionRecord } from '../../../../shared/agent-session/options/reconciliation/structured-agent-session-option-state'
import { permissionPickReplacesAgent } from './structured-agent-session-permission-pick-replacement'

const chat = { sessionId: 's', provider: 'claude' }

describe('warning that a mode change ends background work', () => {
  it('counts an agent that cannot switch live, and one whose saved pick it could not apply', () => {
    // An ordinary Claude process has no answer; a live-switching one says false, or true for a pick it refused.
    expect(permissionPickReplacesAgent({}, chat)).toBe(true)
    const switchesLive = { permissionModeRequiresAcquisition: () => false }
    expect(permissionPickReplacesAgent(switchesLive, chat)).toBe(false)
    const refusedFull = {
      permissionModeRequiresAcquisition: (_id: string, mode: string) => mode === 'full-access'
    }
    expect(permissionPickReplacesAgent(refusedFull, { ...chat, saved: 'ask' })).toBe(false)
    expect(permissionPickReplacesAgent(refusedFull, { ...chat, saved: 'full-access' })).toBe(true)
  })

  it('warns only while background work runs in an agent the pick replaces', () => {
    const warns = (permissionPickReplacesAgent: true | undefined, backgroundWorkRunning: boolean) =>
      structuredAgentSessionPermissionDescriptor({
        record: createStructuredAgentSessionOptionRecord('claude'),
        permissionMode: 'ask',
        launchPermissionMode: 'full-access',
        ...(permissionPickReplacesAgent ? { permissionPickReplacesAgent } : {}),
        backgroundWorkRunning
      })?.pickStopsBackgroundWork
    expect([warns(true, true), warns(true, false), warns(undefined, true)]).toEqual([
      true,
      undefined,
      undefined
    ])
  })
})
