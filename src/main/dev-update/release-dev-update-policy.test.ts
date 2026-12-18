import { describe, expect, it } from 'vitest'
import {
  isNewerDevBuild,
  newestDevRelease,
  parseDevReleaseManifest,
  type DevRelease
} from './release-dev-update-policy'

const asset = (name: string) => ({ name, browser_download_url: `https://example.test/${name}` })
const build = (tag: string, created: string, names = ['orca-windows-setup.exe', 'build.json']) =>
  ({ tag_name: tag, created_at: created, assets: names.map(asset) }) as DevRelease

describe('newestDevRelease', () => {
  it('takes the newest dev build that has both files', () => {
    const releases = [
      build('dev-aaa', '2026-12-08T10:00:00Z'),
      build('dev-ccc', '2026-12-09T10:00:00Z', ['orca-windows-setup.exe']),
      build('v1.4.300', '2026-12-10T10:00:00Z'),
      build('dev-bbb', '2026-12-09T05:00:00Z'),
      { ...build('dev-ddd', '2026-12-11T10:00:00Z'), draft: true }
    ]
    expect(newestDevRelease(releases)?.tag_name).toBe('dev-bbb')
  })

  it('finds nothing in a list without builds', () => {
    expect(newestDevRelease([build('v1', '2026-12-09T10:00:00Z')])).toBeNull()
  })
})

describe('parseDevReleaseManifest', () => {
  const commit = 'a'.repeat(40)
  const sha256 = 'b'.repeat(64)
  it('needs a full commit and hash', () => {
    expect(parseDevReleaseManifest({ commit, sha256, version: '1.4.299' })?.version).toBe('1.4.299')
    expect(parseDevReleaseManifest({ commit: 'abc', sha256 })).toBeNull()
    expect(parseDevReleaseManifest({ commit, sha256: 'xyz' })).toBeNull()
    expect(parseDevReleaseManifest(null)).toBeNull()
  })
})

describe('isNewerDevBuild', () => {
  const run = 'a'.repeat(40)
  const next = 'b'.repeat(40)
  it('offers only a build made after the running one', () => {
    expect(isNewerDevBuild(run, next, '2026-12-08T10:00:00Z', '2026-12-09T10:00:00Z')).toBe(true)
    expect(isNewerDevBuild(run, next, '2026-12-09T10:00:00Z', '2026-12-08T10:00:00Z')).toBe(false)
  })

  it('never offers the running build or one whose date is unknown', () => {
    expect(isNewerDevBuild(run, run, '2026-12-08T10:00:00Z', '2026-12-09T10:00:00Z')).toBe(false)
    expect(isNewerDevBuild(run, next, null, '2026-12-09T10:00:00Z')).toBe(false)
    expect(isNewerDevBuild(run, next, '2026-12-08T10:00:00Z', null)).toBe(false)
  })
})
