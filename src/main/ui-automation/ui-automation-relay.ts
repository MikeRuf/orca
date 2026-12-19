// Fans a UI automation command out to every Orca window showing this runtime and gathers replies.
// Why: on a headless server (`--serve`) the window Mike watches is a paired desktop, reachable only
// through client events, so a command must never be answered by the server alone.
import { randomUUID } from 'node:crypto'
import type { RuntimeClientEvent } from '../../shared/remote-runtime/session-graph/runtime-client-events'
import {
  UI_AUTOMATION_NO_WINDOW,
  type UiAutomationAnswer,
  type UiAutomationCommandEvent,
  type UiAutomationCommandParams,
  type UiAutomationCommandResult,
  type UiAutomationReplyParams
} from '../../shared/ui-automation/ui-automation-protocol'

const DEFAULT_TIMEOUT_MS = 8000
// Other windows get this long after the first answer, so one slow client never stalls the caller.
const GRACE_AFTER_FIRST_MS = 400

type Pending = {
  answers: UiAutomationAnswer[]
  settle: () => void
  graceTimer: ReturnType<typeof setTimeout> | null
}

let emitClientEvent: ((event: RuntimeClientEvent) => void) | null = null
let sendToHostWindow: ((event: UiAutomationCommandEvent) => boolean) | null = null
const pending = new Map<string, Pending>()

export function installUiAutomationRelay(emit: (event: RuntimeClientEvent) => void): void {
  emitClientEvent = emit
}

/** The host's own window; returns false when it cannot take commands (absent or hidden). */
export function setUiAutomationHostWindow(
  send: ((event: UiAutomationCommandEvent) => boolean) | null
): void {
  sendToHostWindow = send
}

export function runUiAutomationCommand(
  params: UiAutomationCommandParams
): Promise<UiAutomationCommandResult> {
  const requestId = randomUUID()
  const event: UiAutomationCommandEvent = {
    type: 'uiAutomationCommand',
    requestId,
    op: params.op,
    args: params.args ?? {}
  }
  return new Promise((resolve, reject) => {
    const entry: Pending = { answers: [], graceTimer: null, settle: () => {} }
    const timeout = setTimeout(() => entry.settle(), params.timeoutMs ?? DEFAULT_TIMEOUT_MS)
    entry.settle = () => {
      clearTimeout(timeout)
      if (entry.graceTimer) {
        clearTimeout(entry.graceTimer)
      }
      pending.delete(requestId)
      if (entry.answers.length === 0) {
        reject(new Error(UI_AUTOMATION_NO_WINDOW))
        return
      }
      resolve({ requestId, answers: entry.answers })
    }
    pending.set(requestId, entry)
    sendToHostWindow?.(event)
    emitClientEvent?.(event)
  })
}

export function acceptUiAutomationReply(reply: UiAutomationReplyParams): { accepted: boolean } {
  const entry = pending.get(reply.requestId)
  if (!entry) {
    return { accepted: false }
  }
  const { requestId: _requestId, ...answer } = reply
  entry.answers.push(answer)
  entry.graceTimer ??= setTimeout(() => entry.settle(), GRACE_AFTER_FIRST_MS)
  return { accepted: true }
}
