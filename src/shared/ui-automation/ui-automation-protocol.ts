// Wire shapes for `ui.automation.command`: the server fans a command out to every Orca window
// showing it (paired desktops through a client event, its own window through IPC) and collects replies.
import * as z from 'zod'

export const UI_AUTOMATION_OPS = [
  'ping',
  'open',
  'highlight',
  'clear',
  'inspect',
  'settingsRows',
  'settingsGet',
  'settingsSet'
] as const
export type UiAutomationOp = (typeof UI_AUTOMATION_OPS)[number]

export const UiAutomationCommandParams = z.object({
  op: z.enum(UI_AUTOMATION_OPS),
  args: z.record(z.string(), z.unknown()).optional(),
  timeoutMs: z.number().int().min(200).max(60_000).optional()
})
export type UiAutomationCommandParams = z.infer<typeof UiAutomationCommandParams>

export type UiAutomationCommandEvent = {
  type: 'uiAutomationCommand'
  requestId: string
  op: UiAutomationOp
  args: Record<string, unknown>
}

export const UiAutomationWindowInfo = z.object({
  id: z.string().max(200),
  kind: z.enum(['host', 'client']),
  platform: z.string().max(40),
  focused: z.boolean(),
  visible: z.boolean(),
  lastInputAt: z.number().nullable()
})
export type UiAutomationWindowInfo = z.infer<typeof UiAutomationWindowInfo>

export const UiAutomationReplyParams = z.object({
  requestId: z.string().max(100),
  window: UiAutomationWindowInfo,
  ok: z.boolean(),
  result: z.unknown().optional(),
  error: z.object({ code: z.string().max(100), message: z.string().max(2000) }).optional()
})
export type UiAutomationReplyParams = z.infer<typeof UiAutomationReplyParams>

export type UiAutomationAnswer = Omit<UiAutomationReplyParams, 'requestId'>

export type UiAutomationCommandResult = { requestId: string; answers: UiAutomationAnswer[] }

export const UI_AUTOMATION_NO_WINDOW = 'no_ui_window'
