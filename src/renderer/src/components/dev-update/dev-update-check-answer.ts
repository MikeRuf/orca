import { toast } from 'sonner'
import type { DevUpdateCheckAnswer } from '../../../../shared/pending-dev-update'
import { translate } from '@/i18n/i18n'
import { pendingDevUpdateLabel } from './use-pending-dev-update'
import { startPendingDevUpdateInstall } from './dev-update-install-flow'

const CHECK_ANSWER_TOAST_ID = 'dev-update-check-answer'
const SHOW_MS = 30_000

export function officialReleaseWarning(): string {
  return translate(
    'auto.components.devUpdate.officialWarning',
    'An official Orca release replaces this fork build and drops its changes.'
  )
}

/** "Check for updates" on a fork build: its own pending build first, the official feed second. */
export function showDevUpdateCheckAnswer(answer: DevUpdateCheckAnswer): void {
  // sonner styles `cancel` as the secondary button: reachable, never the default.
  const cancel = {
    label: translate('auto.components.devUpdate.checkOfficial', 'Check official releases'),
    onClick: () => void window.api.updater.check({ officialRelease: true })
  }
  const { pending } = answer
  if (pending) {
    toast(translate('auto.components.devUpdate.noticeTitle', 'Development update ready'), {
      id: CHECK_ANSWER_TOAST_ID,
      duration: SHOW_MS,
      description: translate(
        'auto.components.devUpdate.checkPendingBody',
        'Your fork build {{value0}} is waiting to be installed. {{value1}}',
        { value0: pending.commit.slice(0, 7), value1: officialReleaseWarning() }
      ),
      action: { label: pendingDevUpdateLabel(pending), onClick: startPendingDevUpdateInstall },
      cancel
    })
    return
  }
  toast(translate('auto.components.devUpdate.checkCurrentTitle', 'This fork build is current'), {
    id: CHECK_ANSWER_TOAST_ID,
    duration: SHOW_MS,
    description: translate(
      'auto.components.devUpdate.checkCurrentBody',
      'Build {{value0}} is running and no newer development build is waiting. {{value1}}',
      { value0: answer.runningCommit.slice(0, 7), value1: officialReleaseWarning() }
    ),
    cancel
  })
}
