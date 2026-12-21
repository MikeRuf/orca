import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { parseOrcaUiLink } from '../../../../shared/ui-automation/ui-automation-targets'
import { openUiTarget, type UiOpenResult } from './ui-automation-open-target'

/** Opens an `orca://` UI link clicked in a chat or opened by the OS; a miss says so in a toast. */
export async function openOrcaUiLinkWithFeedback(link: string): Promise<UiOpenResult> {
  const parsed = parseOrcaUiLink(link)
  if (!parsed) {
    toast.error(translate('uiAutomation.linkInvalid', "That Orca link isn't valid"))
    return { found: false, detail: 'invalid_link' }
  }
  const result = await openUiTarget(parsed.target)
  if (!result.found) {
    toast.error(
      translate(
        'uiAutomation.linkNotFound',
        "Orca can't find what that link points to in this window"
      )
    )
  }
  return result
}

/** OS-opened links: main rings a doorbell, the window pulls, so each link opens exactly once. */
export function registerOrcaUiLinkListener(unsubs: (() => void)[]): void {
  const api = window.api.uiAutomation
  if (!api) {
    return
  }
  const pull = (): void => {
    void api.consumePendingLink().then((link) => {
      if (link) {
        void openOrcaUiLinkWithFeedback(link)
      }
    })
  }
  unsubs.push(api.onLinkPending(pull))
  pull()
}
