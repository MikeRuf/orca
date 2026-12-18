import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import { Button } from '../ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { pendingDevUpdateLabel, usePendingDevUpdate } from './use-pending-dev-update'
import { startPendingDevUpdateInstall } from './dev-update-install-flow'

let forkBuild: Promise<boolean> | null = null

function useIsForkBuild(): boolean {
  const [isFork, setIsFork] = useState(false)
  useEffect(() => {
    let alive = true
    forkBuild ??= window.api?.app?.isForkBuild?.().catch(() => false) ?? Promise.resolve(false)
    void forkBuild.then((value) => alive && setIsFork(value))
    return () => {
      alive = false
    }
  }, [])
  return isFork
}

/**
 * Shown wherever an official release is offered on a fork build. `withInstall` (Settings) also
 * offers the fork's own pending build beside the check button the person used.
 */
export function ForkBuildUpdateNote({
  withInstall = false,
  className = ''
}: {
  withInstall?: boolean
  className?: string
}): React.JSX.Element | null {
  const t = useTranslate()
  const isFork = useIsForkBuild()
  const pending = usePendingDevUpdate()
  if (!isFork && !pending) {
    return null
  }
  return (
    <div className={`flex flex-wrap items-center gap-x-3 gap-y-2 ${className}`}>
      <p className="min-w-0 flex-1 text-xs text-amber-600 dark:text-amber-400">
        {withInstall
          ? t(
              'auto.components.devUpdate.forkBuildSettingsNote',
              'This is a fork build. Check for updates looks for its own development builds first; an official Orca release replaces this fork build and drops its changes.'
            )
          : t(
              'auto.components.devUpdate.officialReleaseLabel',
              'Official Orca release: installing it replaces this fork build and drops its changes.'
            )}
      </p>
      {withInstall && pending ? (
        <Button
          variant="default"
          size="sm"
          onClick={startPendingDevUpdateInstall}
          className="gap-2"
        >
          <Download className="size-3.5" />
          {pendingDevUpdateLabel(pending)}
        </Button>
      ) : null}
    </div>
  )
}
