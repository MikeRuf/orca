import { describe, expect, it } from 'vitest'
import {
  pendingDevUpdateOfferKey,
  routeUpdateCheck,
  type PendingDevUpdate
} from './pending-dev-update'

const pending: PendingDevUpdate = {
  commit: 'cf7e9751afdb1165384ddcf56b7dda66ef1cc61e',
  version: '1.4.308',
  installer: 'C:\\projects\\orca-win\\dist\\orca-windows-setup.exe',
  builtAt: '2026-12-13T00:21:10'
}

describe('routeUpdateCheck', () => {
  it('offers the pending fork build before any official release', () => {
    expect(routeUpdateCheck({ forkBuild: true, pending })).toBe('dev-pending')
    expect(routeUpdateCheck({ forkBuild: true, pending, options: {} })).toBe('dev-pending')
    // A modifier click (RC, perf) is still a plain check: it must not skip the fork's build.
    expect(
      routeUpdateCheck({
        forkBuild: true,
        pending,
        options: { includePrerelease: true, includePerfPrerelease: true }
      })
    ).toBe('dev-pending')
    // A pending note alone marks a fork build, even when the build carries no fork name.
    expect(routeUpdateCheck({ forkBuild: false, pending })).toBe('dev-pending')
  })

  it('says a fork build with nothing pending is current instead of asking the official feed', () => {
    expect(routeUpdateCheck({ forkBuild: true, pending: null })).toBe('dev-current')
  })

  it('reaches the official feed only when the check names it', () => {
    expect(routeUpdateCheck({ forkBuild: true, pending, options: { officialRelease: true } })).toBe(
      'official'
    )
    expect(
      routeUpdateCheck({ forkBuild: true, pending: null, options: { officialRelease: true } })
    ).toBe('official')
    expect(
      routeUpdateCheck({ forkBuild: true, pending, options: { ignoreUpdateDelay: false } })
    ).toBe('official')
    expect(
      routeUpdateCheck({ forkBuild: true, pending, options: { channel: 'rc', targetTag: 'v1' } })
    ).toBe('official')
  })

  it('leaves an official build alone', () => {
    expect(routeUpdateCheck({ forkBuild: false, pending: null })).toBe('official')
  })
})

describe('pendingDevUpdateOfferKey', () => {
  it('tells a rebuild of the same commit apart', () => {
    expect(pendingDevUpdateOfferKey(pending)).not.toBe(
      pendingDevUpdateOfferKey({ ...pending, builtAt: '2026-12-13T05:07:55' })
    )
  })
})
