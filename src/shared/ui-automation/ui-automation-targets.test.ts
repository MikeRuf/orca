import { describe, expect, it } from 'vitest'
import {
  formatOrcaUiLink,
  isOrcaUiLink,
  parseOrcaUiLink,
  parseUiTargetSpec,
  type UiLinkTarget
} from './ui-automation-targets'

describe('orca:// UI links', () => {
  const targets: UiLinkTarget[] = [
    { kind: 'chat', sessionId: '12bc6eb8-da45-4f6f-aabb-e24ee4a0bb6a' },
    { kind: 'history', sessionId: 'abc_123' },
    { kind: 'workspace', worktreeId: 'repo-1::/home/mike/projects/orca' },
    { kind: 'tab', tabId: 'tab:42' },
    { kind: 'settings', pane: 'general' },
    {
      kind: 'settings',
      pane: 'appearance',
      find: 'Theme & colors',
      section: 'settings-title:Theme'
    }
  ]

  it.each(targets)('round-trips %o', (target) => {
    expect(parseOrcaUiLink(formatOrcaUiLink(target))).toEqual({ target })
    expect(parseOrcaUiLink(formatOrcaUiLink(target, 'env-1'))).toEqual({ target, env: 'env-1' })
  })

  it('rejects other orca links and malformed ids', () => {
    expect(isOrcaUiLink('orca://skill/install?x=1')).toBe(false)
    expect(isOrcaUiLink('orca://chat/a/b')).toBe(false)
    expect(isOrcaUiLink('orca://chat/has%20space')).toBe(false)
    expect(isOrcaUiLink('orca://settings/Bad_Pane')).toBe(false)
    expect(isOrcaUiLink('https://chat/abc')).toBe(false)
  })
})

describe('parseUiTargetSpec', () => {
  it('reads kind:value specs', () => {
    expect(parseUiTargetSpec('settings:general/Theme')).toEqual({
      kind: 'settings',
      pane: 'general',
      find: 'Theme'
    })
    expect(parseUiTargetSpec('css:.foo > .bar')).toEqual({ kind: 'css', selector: '.foo > .bar' })
    expect(parseUiTargetSpec('workspace:w1')).toEqual({ kind: 'workspace', worktreeId: 'w1' })
  })

  it('accepts links and refuses unknown kinds', () => {
    expect(parseUiTargetSpec('orca://tab/t1')).toEqual({ kind: 'tab', tabId: 't1' })
    expect(parseUiTargetSpec('nope:x')).toBeNull()
    expect(parseUiTargetSpec('chat:')).toBeNull()
  })
})
