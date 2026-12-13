import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import type { PendingDevUpdate } from '../../../../shared/pending-dev-update'
import { translate } from '@/i18n/i18n'

/** The locally built Orca waiting to be installed (Windows desktop only), or null. */
export function usePendingDevUpdate(): PendingDevUpdate | null {
  return usePendingDevUpdateState().pending
}

/** `loaded` separates "nothing on offer" from "not asked yet", which a window reload starts in. */
export function usePendingDevUpdateState(): { pending: PendingDevUpdate | null; loaded: boolean } {
  const [state, setState] = useState<{ pending: PendingDevUpdate | null; loaded: boolean }>({
    pending: null,
    loaded: false
  })
  const setPending = (pending: PendingDevUpdate | null): void => setState({ pending, loaded: true })
  useEffect(() => {
    const api = window.api?.app
    if (!api?.getPendingDevUpdate) {
      return undefined
    }
    let alive = true
    void api
      .getPendingDevUpdate()
      .then((value) => alive && setPending(value))
      .catch(() => undefined)
    const off = api.onPendingDevUpdateChanged((value) => setPending(value))
    return () => {
      alive = false
      off()
    }
  }, [])
  return state
}

export function installPendingDevUpdate(): void {
  void window.api.app.installPendingDevUpdate().catch((error: unknown) => {
    toast.error(
      translate(
        'auto.components.devUpdate.installFailed',
        'Could not start the update: {{value0}}',
        {
          value0: error instanceof Error ? error.message : String(error)
        }
      )
    )
  })
}

export function pendingDevUpdateLabel(pending: PendingDevUpdate): string {
  return translate(
    'auto.components.devUpdate.menuLabel',
    'Install Pending Development Update ({{value0}})',
    { value0: pending.commit.slice(0, 7) }
  )
}
