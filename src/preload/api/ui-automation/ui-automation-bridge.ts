import { ipcRenderer } from 'electron'
import type { UiAutomationCommandEvent } from '../../../shared/ui-automation/ui-automation-protocol'
import type { UiAutomationApi } from './ui-automation-api'

export const uiAutomationApi: UiAutomationApi = {
  onCommand: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, command: UiAutomationCommandEvent): void =>
      callback(command)
    ipcRenderer.on('ui:automationCommand', listener)
    return () => ipcRenderer.removeListener('ui:automationCommand', listener)
  },
  reply: (reply) => ipcRenderer.invoke('ui:automationReply', reply),
  onLinkPending: (callback) => {
    const listener = (): void => callback()
    ipcRenderer.on('ui:orcaUiLinkPending', listener)
    return () => ipcRenderer.removeListener('ui:orcaUiLinkPending', listener)
  },
  consumePendingLink: () => ipcRenderer.invoke('ui:consumePendingOrcaUiLink')
}
