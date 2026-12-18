import type { UpdateCheckOptions } from './updater/update-status-types'

/** A locally built fork installer waiting beside its build, newer than the running app. */
export type PendingDevUpdate = {
  commit: string
  version: string
  installer: string
  builtAt: string
  /** The unpacked app copied beside the install while Orca ran; after quit it is only swapped in. */
  staged?: string
}

export const PENDING_DEV_UPDATE_CHANGED_CHANNEL = 'devUpdate:changed'
/** Main asks the window to run the install flow (from the tray menu). */
export const PENDING_DEV_UPDATE_INSTALL_REQUESTED_CHANNEL = 'devUpdate:installRequested'
/** Main answers a "check for updates" on a fork build itself; the window shows the choice. */
export const DEV_UPDATE_CHECK_ANSWERED_CHANNEL = 'devUpdate:checkAnswered'

export type DevUpdateCheckAnswer = { pending: PendingDevUpdate | null; runningCommit: string }

/** A rebuild of the same commit gets a new builtAt, so it is a new offer. */
export function pendingDevUpdateOfferKey(pending: PendingDevUpdate): string {
  return `${pending.commit}@${pending.builtAt}`
}

export type UpdateCheckRoute = 'official' | 'dev-pending' | 'dev-current'

/**
 * An official release replaces a fork build and drops its changes, so on a fork build only a
 * check that names the official feed reaches it; a plain "check for updates" is about the fork.
 */
export function routeUpdateCheck(input: {
  forkBuild: boolean
  pending: PendingDevUpdate | null
  options?: UpdateCheckOptions
}): UpdateCheckRoute {
  const { options } = input
  const namesOfficialFeed =
    options?.officialRelease === true ||
    options?.localBuild === true ||
    Boolean(options?.targetTag) ||
    options?.ignoreUpdateDelay !== undefined
  if (namesOfficialFeed) {
    return 'official'
  }
  if (input.pending) {
    return 'dev-pending'
  }
  return input.forkBuild ? 'dev-current' : 'official'
}
