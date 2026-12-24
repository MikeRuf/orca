import { createHash } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { mkdir, readdir, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import {
  DEV_RELEASE_INSTALLER,
  DEV_RELEASE_MANIFEST,
  DEV_RELEASE_REPO,
  isNewerDevBuild,
  newestDevRelease,
  parseDevReleaseManifest,
  type DevRelease
} from './release-dev-update-policy'
import {
  pendingDevUpdateMarkerPath,
  readPendingDevUpdate,
  runningDevBuildCommit
} from './pending-dev-update'

// Machines that build Orca themselves get the note from build-orca-win.ps1. Every other machine
// running the fork (Robert's, 2026-12-09) never would, so it fetches the build orca-ship.sh
// published and writes the same note: the notice, tray item and install flow then work unchanged.
const FIRST_CHECK_MS = 2 * 60_000
const CHECK_EVERY_MS = 6 * 60 * 60_000
const API = 'https://api.github.com'

function repo(): string {
  return process.env.ORCA_DEV_UPDATE_REPO?.trim() || DEV_RELEASE_REPO
}

async function getJson(url: string): Promise<unknown> {
  const response = await fetch(url, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'orca-dev-update' }
  })
  if (!response.ok) {
    throw new Error(`${response.status} from ${url}`)
  }
  return response.json()
}

async function commitDate(commit: string): Promise<string | null> {
  try {
    const body = (await getJson(`${API}/repos/${repo()}/commits/${commit}`)) as {
      commit?: { committer?: { date?: string } }
    }
    return body.commit?.committer?.date ?? null
  } catch {
    return null
  }
}

/** Streams the installer to a .part file, hashing as it goes; only a matching hash is kept. */
async function download(url: string, target: string, sha256: string): Promise<boolean> {
  const response = await fetch(url, { headers: { 'User-Agent': 'orca-dev-update' } })
  if (!response.ok || !response.body) {
    return false
  }
  const part = `${target}.part`
  const hash = createHash('sha256')
  const source = Readable.fromWeb(response.body as Parameters<typeof Readable.fromWeb>[0])
  source.on('data', (chunk: Buffer) => hash.update(chunk))
  await pipeline(source, createWriteStream(part))
  if (hash.digest('hex') !== sha256) {
    await rm(part, { force: true })
    return false
  }
  await rename(part, target)
  return true
}

let running = false

/** One pass: find the newest published build, fetch and verify it, and offer it. */
export async function checkReleasedDevUpdate(): Promise<void> {
  const marker = pendingDevUpdateMarkerPath()
  const current = runningDevBuildCommit()
  // A build already on offer (local or fetched) stays; an unknown running commit cannot compare.
  if (running || !marker || !/^[0-9a-f]{40}$/.test(current) || /^0+$/.test(current)) {
    return
  }
  if (readPendingDevUpdate()) {
    return
  }
  running = true
  try {
    const release = newestDevRelease(
      (await getJson(`${API}/repos/${repo()}/releases?per_page=20`)) as DevRelease[]
    )
    if (!release) {
      return
    }
    const asset = (name: string) => release.assets.find((a) => a.name === name)!
    const manifest = parseDevReleaseManifest(
      await getJson(asset(DEV_RELEASE_MANIFEST).browser_download_url)
    )
    if (!manifest) {
      return
    }
    const [runningDate, candidateDate] = await Promise.all([
      commitDate(current),
      commitDate(manifest.commit)
    ])
    if (!isNewerDevBuild(current, manifest.commit, runningDate, candidateDate)) {
      return
    }
    const downloads = path.join(path.dirname(marker), 'downloads')
    const dir = path.join(downloads, manifest.commit)
    const installer = path.join(dir, DEV_RELEASE_INSTALLER)
    await mkdir(dir, { recursive: true })
    if (
      !(await download(
        asset(DEV_RELEASE_INSTALLER).browser_download_url,
        installer,
        manifest.sha256
      ))
    ) {
      return
    }
    // Older downloads are superseded; the one just verified is the only one worth keeping.
    for (const entry of await readdir(downloads)) {
      if (entry !== manifest.commit) {
        await rm(path.join(downloads, entry), { recursive: true, force: true })
      }
    }
    // A local build may have written its own note meanwhile; that one wins.
    if (readPendingDevUpdate()) {
      return
    }
    const note = {
      commit: manifest.commit,
      version: manifest.version,
      installer,
      builtAt: manifest.builtAt,
      // A local build may have staged this same commit beside the install; the swap takes seconds
      // where the installer takes minutes. readPendingDevUpdate uses it only if its stamp matches.
      staged: `${path.dirname(process.execPath)}.next`,
      source: `https://github.com/${repo()}/releases/tag/${release.tag_name}`
    }
    await writeFile(`${marker}.tmp`, JSON.stringify(note, null, 2))
    await rename(`${marker}.tmp`, marker)
  } catch {
    // Offline or rate-limited: the next pass tries again.
  } finally {
    running = false
  }
}

/** Checks soon after launch and every few hours; Windows only, like the note it writes. */
export function startReleasedDevUpdateChecks(): () => void {
  if (process.platform !== 'win32' || process.env.ORCA_DEV_UPDATE_RELEASES === '0') {
    return () => {}
  }
  const first = setTimeout(() => void checkReleasedDevUpdate(), FIRST_CHECK_MS)
  const every = setInterval(() => void checkReleasedDevUpdate(), CHECK_EVERY_MS)
  first.unref?.()
  every.unref?.()
  return () => {
    clearTimeout(first)
    clearInterval(every)
  }
}
