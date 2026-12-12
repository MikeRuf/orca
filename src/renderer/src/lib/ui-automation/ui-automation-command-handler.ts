// Runs a UI command an agent sent through `ui.automation.command` and builds this window's answer.
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type {
  UiAutomationCommandEvent,
  UiAutomationReplyParams,
  UiAutomationWindowInfo
} from '../../../../shared/ui-automation/ui-automation-protocol'
import { parseUiTargetSpec } from '../../../../shared/ui-automation/ui-automation-targets'
import { openUiTarget, waitForUiElement } from './ui-automation-open-target'
import { isShown, uiTargetFinder } from './ui-automation-find-element'
import { clearUiMarks, markUiElement } from './ui-automation-marks'
import { inspectUi } from './ui-automation-inspect'
import { getSettingValues, listSettingsRows, setSettingValue } from './ui-automation-settings'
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

function isString(value: unknown): value is string {
  return typeof value === 'string'
}

class UiCommandError extends Error {
  constructor(readonly code: string) {
    super(code)
  }
}

function targetArg(args: Record<string, unknown>) {
  const target = parseUiTargetSpec(typeof args.target === 'string' ? args.target : '')
  if (!target) {
    throw new UiCommandError('invalid_target')
  }
  return target
}

// Marks what Mike would see: if the element is hidden (another workspace, a closed panel, a row the
// list has not drawn) the target is opened first, the way a link would open it.
async function highlight(args: Record<string, unknown>): Promise<unknown> {
  const target = targetArg(args)
  const find = uiTargetFinder(target)
  let opened = false
  if (!isShown(find())) {
    const outcome = await openUiTarget(target)
    opened = true
    if (!outcome.found) {
      return { found: false, detail: outcome.detail }
    }
  }
  const element = await waitForUiElement(() => {
    const candidate = find()
    return isShown(candidate) ? candidate : null
  })
  if (!element) {
    return { found: false, detail: 'element_not_shown' }
  }
  const cleared = args.add === true ? 0 : clearUiMarks()
  const marked = markUiElement(find, {
    note: typeof args.note === 'string' ? args.note : undefined,
    untilClick: args.untilClick === true,
    forSeconds: typeof args.forSeconds === 'number' ? args.forSeconds : undefined
  })
  return { found: marked, opened, cleared }
}

async function runCommand(event: UiAutomationCommandEvent): Promise<unknown> {
  switch (event.op) {
    case 'ping':
      return { pong: true }
    case 'open':
      return openUiTarget(targetArg(event.args))
    case 'highlight':
      return highlight(event.args)
    case 'clear':
      return { cleared: clearUiMarks() }
    case 'inspect':
      return inspectUi()
    case 'settingsRows':
      return listSettingsRows(typeof event.args.find === 'string' ? event.args.find : undefined)
    case 'settingsGet': {
      const keys = Array.isArray(event.args.keys) ? event.args.keys.filter(isString) : []
      return { values: getSettingValues(keys) }
    }
    case 'settingsSet': {
      if (typeof event.args.key !== 'string' || !('value' in event.args)) {
        throw new UiCommandError('invalid_arguments')
      }
      return setSettingValue(event.args.key, event.args.value)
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
