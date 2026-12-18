// `orca://workspace|tab|chat|history|settings` links opened from outside Orca (a browser, a document).
import { ipcMain, type BrowserWindow } from 'electron'
import { isOrcaUiLink } from '../../shared/ui-automation/ui-automation-targets'
import { PendingDeepLinkState } from '../startup/open-routing/skill-share-deep-link-state'

const pendingUiLink = new PendingDeepLinkState(
  (argv) => argv.find((value) => isOrcaUiLink(value)) ?? null
)

/** Holds the link; a live window gets a doorbell and pulls it, so it opens exactly once. */
export function captureOrcaUiLink(argv: readonly string[], window?: BrowserWindow | null): void {
  pendingUiLink.capture(argv, () => {
    if (window && !window.isDestroyed()) {
      window.webContents.send('ui:orcaUiLinkPending')
    }
  })
}

export function registerOrcaUiLinkIpc(): void {
  ipcMain.handle('ui:consumePendingOrcaUiLink', () => pendingUiLink.consume())
}
