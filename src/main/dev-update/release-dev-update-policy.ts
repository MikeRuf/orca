// Pure rules for the published fork builds, kept apart from fetching so they can be tested.

/** The fork whose GitHub releases carry its Windows builds; ORCA_DEV_UPDATE_REPO overrides it. */
export const DEV_RELEASE_REPO = 'MikeRuf/orca'
export const DEV_RELEASE_TAG_PREFIX = 'dev-'
export const DEV_RELEASE_INSTALLER = 'orca-windows-setup.exe'
/** Written by orca-ship.sh next to the installer: {"commit", "version", "builtAt", "sha256"}. */
export const DEV_RELEASE_MANIFEST = 'build.json'

export type DevReleaseAsset = { name: string; browser_download_url: string; size?: number }
export type DevRelease = {
  tag_name: string
  draft?: boolean
  created_at?: string
  assets: DevReleaseAsset[]
}
export type DevReleaseManifest = {
  commit: string
  version: string
  builtAt: string
  sha256: string
}

/** The newest published build that has both files; drafts and other tags are not builds. */
export function newestDevRelease(releases: readonly DevRelease[]): DevRelease | null {
  const builds = releases.filter(
    (release) =>
      !release.draft &&
      release.tag_name.startsWith(DEV_RELEASE_TAG_PREFIX) &&
      release.assets.some((asset) => asset.name === DEV_RELEASE_INSTALLER) &&
      release.assets.some((asset) => asset.name === DEV_RELEASE_MANIFEST)
  )
  builds.sort((a, b) => Date.parse(b.created_at ?? '') - Date.parse(a.created_at ?? ''))
  return builds[0] ?? null
}

export function parseDevReleaseManifest(value: unknown): DevReleaseManifest | null {
  if (!value || typeof value !== 'object') {
    return null
  }
  const raw = value as Record<string, unknown>
  const commit = typeof raw.commit === 'string' ? raw.commit.trim().toLowerCase() : ''
  const sha256 = typeof raw.sha256 === 'string' ? raw.sha256.trim().toLowerCase() : ''
  if (!/^[0-9a-f]{40}$/.test(commit) || !/^[0-9a-f]{64}$/.test(sha256)) {
    return null
  }
  return {
    commit,
    sha256,
    version: typeof raw.version === 'string' ? raw.version : '',
    builtAt: typeof raw.builtAt === 'string' ? raw.builtAt : ''
  }
}

/**
 * Offer a published build only when its commit is newer than the running one. Why dates and not
 * ancestry: every integrate build rewrites the fork's `mike` branch, so two builds are rarely
 * ancestors of each other, while each build's commit is made fresh at build time. An unknown date
 * on either side means no offer: offering an older build would downgrade the app.
 */
export function isNewerDevBuild(
  runningCommit: string,
  candidateCommit: string,
  runningDate: string | null,
  candidateDate: string | null
): boolean {
  if (!candidateCommit || runningCommit.startsWith(candidateCommit)) {
    return false
  }
  const running = Date.parse(runningDate ?? '')
  const candidate = Date.parse(candidateDate ?? '')
  return Number.isFinite(running) && Number.isFinite(candidate) && candidate > running
}
