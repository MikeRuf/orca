// How a fork or branch build names itself in Help > About and Settings > About. Official builds
// get null and show exactly what upstream shows. Without this, a build of Mike's fork read like
// the official release of the same version number (2026-12-11).

export type DevBuildLabel = {
  /** Appended to the version: "1.4.301 (development build mike@5c8e817)". */
  versionSuffix: string
  /** One sentence for the About panel and Settings. */
  note: string
}

export function describeDevBuild(devRef: string | null, builtAt: string): DevBuildLabel | null {
  const ref = devRef?.trim()
  if (!ref) {
    return null
  }
  const at = ref.lastIndexOf('@')
  const branch = at > 0 ? ref.slice(0, at) : ref
  const commit = at > 0 ? ref.slice(at + 1) : ''
  const time = Date.parse(builtAt)
  const when = Number.isFinite(time)
    ? `${new Date(time).toISOString().slice(0, 16).replace('T', ' ')} UTC`
    : ''
  return {
    versionSuffix: `development build ${ref}`,
    note: `Development build of branch ${branch}${commit ? ` at commit ${commit}` : ''}${
      when ? `, built ${when}` : ''
    }. Not an official Orca release.`
  }
}

export function withDevBuildVersion(version: string, label: DevBuildLabel | null): string {
  return label ? `${version} (${label.versionSuffix})` : version
}
