import { ipcMain, type BrowserWindow } from 'electron'
import { UiAutomationReplyParams } from '../../shared/ui-automation/ui-automation-protocol'
import { acceptUiAutomationReply, setUiAutomationHostWindow } from './ui-automation-relay'

let replyHandlerRegistered = false

/** Lets the host's own window take UI commands; a hidden window (a `--serve` host) never answers. */
export function registerUiAutomationHostWindow(mainWindow: BrowserWindow): void {
  setUiAutomationHostWindow((event) => {
    if (mainWindow.isDestroyed() || !mainWindow.isVisible()) {
      return false
    }
    mainWindow.webContents.send('ui:automationCommand', event)
    return true
  })
  mainWindow.once('closed', () => setUiAutomationHostWindow(null))
  if (replyHandlerRegistered) {
    return
  }
  replyHandlerRegistered = true
  ipcMain.handle('ui:automationReply', (_event, raw: unknown) => {
    const parsed = UiAutomationReplyParams.safeParse(raw)
    return parsed.success ? acceptUiAutomationReply(parsed.data) : { accepted: false }
  })
}
