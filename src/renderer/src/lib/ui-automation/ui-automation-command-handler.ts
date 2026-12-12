// Runs a UI command an agent sent through `ui.automation.command` and builds this window's answer.
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type {
  UiAutomationCommandEvent,
  UiAutomationReplyParams,
  UiAutomationWindowInfo
} from '../../../../shared/ui-automation/ui-automation-protocol'
import { parseUiTargetSpec } from '../../../../shared/ui-automation/ui-automation-targets'
import { openUiTarget } from './ui-automation-open-target'
import { createNonSecureContextUuid as createBrowserUuid } from '../../../../shared/identifiers/non-secure-context-uuid'

const windowId = createBrowserUuid()
let lastInputAt: number | null = null
let inputTrackingInstalled = false

// Lets `inspect` and the CLI tell which window Mike is actually using.
function trackInput(): void {
  if (inputTrackingInstalled) {
    return
  }
  inputTrackingInstalled = true
  const note = (): void => {
    lastInputAt = Date.now()
  }
  for (const type of ['pointerdown', 'keydown', 'wheel']) {
    window.addEventListener(type, note, { capture: true, passive: true })
  }
}

function windowInfo(kind: UiAutomationWindowInfo['kind']): UiAutomationWindowInfo {
  return {
    id: windowId,
    kind,
    platform: navigator.platform.slice(0, 40),
    focused: document.hasFocus(),
    visible: document.visibilityState === 'visible',
    lastInputAt
  }
}

class UiCommandError extends Error {
  constructor(readonly code: string) {
    super(code)
  }
}

async function runCommand(event: UiAutomationCommandEvent): Promise<unknown> {
  switch (event.op) {
    case 'ping':
      return { pong: true }
    case 'open': {
      const spec = typeof event.args.target === 'string' ? event.args.target : ''
      const target = parseUiTargetSpec(spec)
      if (!target) {
        throw new UiCommandError('invalid_target')
      }
      return openUiTarget(target)
    }
    default:
      throw new UiCommandError('unsupported_op')
  }
}

export async function answerUiAutomationCommand(
  event: UiAutomationCommandEvent,
  kind: UiAutomationWindowInfo['kind']
): Promise<UiAutomationReplyParams> {
  trackInput()
  try {
    const result = await runCommand(event)
    return { requestId: event.requestId, window: windowInfo(kind), ok: true, result }
  } catch (error) {
    const code = error instanceof UiCommandError ? error.code : 'command_failed'
    const message = error instanceof Error ? error.message : String(error)
    return {
      requestId: event.requestId,
      window: windowInfo(kind),
      ok: false,
      error: { code, message: message.slice(0, 2000) }
    }
  }
}

/** A paired server's command: answer on that server. */
export function answerRuntimeUiAutomationCommand(
  environmentId: string,
  event: UiAutomationCommandEvent
): void {
  void answerUiAutomationCommand(event, 'client').then((reply) =>
    callRuntimeRpc({ kind: 'environment', environmentId }, 'ui.automation.reply', reply).catch(
      (error: unknown) => console.warn('[ui-automation] reply failed', error)
    )
  )
}

/** This window's own runtime: commands and replies travel over IPC. */
export function registerHostUiAutomationCommands(unsubs: (() => void)[]): void {
  const api = window.api.uiAutomation
  if (!api) {
    return
  }
  trackInput()
  unsubs.push(
    api.onCommand((event) => {
      void answerUiAutomationCommand(event, 'host').then((reply) => api.reply(reply))
    })
  )
}
