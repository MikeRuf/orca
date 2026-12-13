import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { usePendingDevUpdateState } from './use-pending-dev-update'
import {
  PENDING_DEV_UPDATE_TOAST_ID,
  setPendingDevUpdateToastId,
  startPendingDevUpdateInstall
} from './dev-update-install-flow'
import {
  createPendingDevUpdateNotice,
  LEGACY_DISMISSED_COMMIT_KEY
} from './dev-update-notice-offers'
import { showDevUpdateCheckAnswer } from './dev-update-check-answer'

function createNotice(): ReturnType<typeof createPendingDevUpdateNotice> {
  // Dismissals saved by commit alone outlived rebuilds and restarts.
  localStorage.removeItem(LEGACY_DISMISSED_COMMIT_KEY)
  return createPendingDevUpdateNotice(
    {
      dismiss: (id) => toast.dismiss(id),
      show: (id, pending, onDismiss) => {
        setPendingDevUpdateToastId(id)
        toast(translate('auto.components.devUpdate.noticeTitle', 'Development update ready'), {
          id,
          duration: Number.POSITIVE_INFINITY,
          description: translate(
            'auto.components.devUpdate.noticeBody',
            'Your build {{value0}} is ready. Orca restarts to install it once no chat on it is mid-reply; background sessions keep running.',
            { value0: pending.commit.slice(0, 7) }
          ),
          action: {
            label: translate('auto.components.devUpdate.install', 'Install'),
            onClick: startPendingDevUpdateInstall
          },
          onDismiss
        })
      }
    },
    sessionStorage,
    PENDING_DEV_UPDATE_TOAST_ID
  )
}

/** Lower-right notice that stays until installed or closed; see createPendingDevUpdateNotice. */
export function PendingDevUpdateNotice(): null {
  const { pending, loaded } = usePendingDevUpdateState()
  const [notice] = useState(createNotice)
  // The tray's install item asks the window to run the same chat-aware flow.
  useEffect(
    () => window.api?.app?.onPendingDevUpdateInstallRequested?.(startPendingDevUpdateInstall),
    []
  )
  useEffect(() => window.api?.app?.onDevUpdateCheckAnswered?.(showDevUpdateCheckAnswer), [])
  useEffect(() => {
    // Before the first answer "nothing on offer" is unknown, and would drop a reload's dismissal.
    if (loaded) {
      notice.offer(pending)
    }
  }, [notice, pending, loaded])
  return null
}
