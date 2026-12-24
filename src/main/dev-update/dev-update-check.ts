import { BrowserWindow } from 'electron'
import {
  DEV_UPDATE_CHECK_ANSWERED_CHANNEL,
  routeUpdateCheck,
  type DevUpdateCheckAnswer
} from '../../shared/pending-dev-update'
import type { UpdateCheckOptions } from '../../shared/updater/update-status-types'
import {
  pendingDevUpdateMarkerPath,
  readPendingDevUpdate,
  runningDevBuildCommit
} from './pending-dev-update'

// Defined by feat/build-info-status's build config; absent (not a string) in a build without it.
declare const ORCA_DEV_RELEASE_REF: string | null | undefined

/** A fork build on a machine where development updates arrive (Windows). */
export function isDevUpdateBuild(): boolean {
  if (!pendingDevUpdateMarkerPath()) {
    return false
  }
  const named = typeof ORCA_DEV_RELEASE_REF === 'string' && ORCA_DEV_RELEASE_REF.length > 0
  return named || readPendingDevUpdate() !== null
}

/**
 * Every "check for updates" entry point calls this first. True means the check was answered
 * about the fork's own builds and the official updater must not run.
 */
export function answerUpdateCheckForDevBuild(options?: UpdateCheckOptions): boolean {
  const pending = readPendingDevUpdate()
  if (routeUpdateCheck({ forkBuild: isDevUpdateBuild(), pending, options }) === 'official') {
    return false
  }
  const answer: DevUpdateCheckAnswer = { pending, runningCommit: runningDevBuildCommit() }
  const window =
    BrowserWindow.getFocusedWindow() ??
    BrowserWindow.getAllWindows().find((candidate) => !candidate.isDestroyed())
  window?.webContents.send(DEV_UPDATE_CHECK_ANSWERED_CHANNEL, answer)
  return true
}
