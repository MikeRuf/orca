import type {
  UiAutomationCommandEvent,
  UiAutomationReplyParams
} from '../../../shared/ui-automation/ui-automation-protocol'

/** The host's own window: UI commands from its runtime, and `orca://` links opened from the OS. */
export type UiAutomationApi = {
  onCommand: (callback: (event: UiAutomationCommandEvent) => void) => () => void
  reply: (reply: UiAutomationReplyParams) => Promise<{ accepted: boolean }>
  onLinkPending: (callback: () => void) => () => void
  consumePendingLink: () => Promise<string | null>
}
