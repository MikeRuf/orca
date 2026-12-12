import { describe, expect, it } from 'vitest'
import { describeDevBuild, withDevBuildVersion } from './dev-build-label'

describe('describeDevBuild', () => {
  it('leaves official builds alone', () => {
    expect(describeDevBuild(null, '2026-12-10T19:59:00Z')).toBeNull()
    expect(describeDevBuild('  ', '')).toBeNull()
    expect(withDevBuildVersion('1.4.301', null)).toBe('1.4.301')
  })

  it('names the branch, commit and build time', () => {
    const label = describeDevBuild('mike@5c8e817', '2026-12-10T19:59:30.123Z')
    expect(withDevBuildVersion('1.4.301', label)).toBe('1.4.301 (development build mike@5c8e817)')
    expect(label?.note).toBe(
      'Development build of branch mike at commit 5c8e817, built 2026-12-10 19:59 UTC. Not an official Orca release.'
    )
  })

  it('copes with a ref without a commit and an unknown time', () => {
    expect(describeDevBuild('feature-x', '')?.note).toBe(
      'Development build of branch feature-x. Not an official Orca release.'
    )
  })
})
