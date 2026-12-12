import type { CommandHandler, HandlerContext } from '../dispatch/dispatch'
import { getOptionalStringFlag, getRequiredStringFlag } from '../arguments/flags'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError, RuntimeRpcFailureError } from '../runtime/connection/types'
import type { RuntimeWorktreeRecord } from '../../shared/worktree/catalog/runtime-worktree-contracts'
import { resolveCurrentWorktreeSelector } from '../workspace-selection/workspace-selector'
import {
  formatOrcaUiLink,
  parseUiTargetSpec,
  type UiLinkTarget
} from '../../shared/ui-automation/ui-automation-targets'
import type {
  UiAutomationCommandParams,
  UiAutomationCommandResult
} from '../../shared/ui-automation/ui-automation-protocol'

const DEFAULT_TIMEOUT_MS = 8000

async function currentWorktreeId(ctx: HandlerContext): Promise<string> {
  const selector =
    getOptionalStringFlag(ctx.flags, 'worktree') ??
    (await resolveCurrentWorktreeSelector(ctx.cwd, ctx.client))
  const shown = await ctx.client.call<{ worktree: RuntimeWorktreeRecord }>('worktree.show', {
    worktree: selector
  })
  return shown.result.worktree.id
}

async function linkTarget(ctx: HandlerContext): Promise<UiLinkTarget> {
  const kind = getRequiredStringFlag(ctx.flags, 'kind')
  const id = getOptionalStringFlag(ctx.flags, 'id')
  if (kind === 'chat' || kind === 'history') {
    const sessionId = id ?? process.env.ORCA_AGENT_SESSION_ID
    if (!sessionId) {
      throw new RuntimeClientError(
        'invalid_argument',
        `orca ui link ${kind} needs a session id outside an Orca chat`
      )
    }
    return { kind, sessionId }
  }
  if (kind === 'workspace') {
    return { kind, worktreeId: id ?? (await currentWorktreeId(ctx)) }
  }
  const spec = parseUiTargetSpec(`${kind}:${id ?? ''}`)
  if (!spec || spec.kind === 'css') {
    throw new RuntimeClientError(
      'invalid_argument',
      'Kinds: chat, workspace, tab, history, settings (settings takes <pane>[/<row title>])'
    )
  }
  return spec
}

// The server's codes stay as the error code (scripts match on them); the message says what to do.
function explainFailure(error: unknown, timeoutMs: number): unknown {
  if (!(error instanceof RuntimeRpcFailureError)) {
    return error
  }
  if (error.code === 'no_ui_window') {
    return new RuntimeClientError(
      'no_ui_window',
      `No Orca window answered within ${timeoutMs} ms. Open the Orca desktop app (or a paired web client) on this server; a desktop app older than this server's build cannot answer either.`
    )
  }
  if (error.code === 'method_not_found') {
    return new RuntimeClientError(
      'method_not_found',
      'This Orca server predates UI automation (ui.automation.command); update it.'
    )
  }
  return error
}

async function sendCommand(ctx: HandlerContext, params: UiAutomationCommandParams): Promise<void> {
  const timeoutMs = params.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const response = await ctx.client
    .call<UiAutomationCommandResult>(
      'ui.automation.command',
      { ...params, timeoutMs },
      { timeoutMs: timeoutMs + 5000 }
    )
    .catch((error: unknown) => {
      throw explainFailure(error, timeoutMs)
    })
  printResult(response, ctx.json, (result) =>
    result.answers
      .map((answer) => {
        const where = `${answer.window.kind} window (${answer.window.platform}${answer.window.focused ? ', focused' : ''})`
        if (!answer.ok) {
          return `${where}: error ${answer.error?.code ?? 'unknown'}`
        }
        const outcome = answer.result as { found?: boolean; detail?: string } | undefined
        if (outcome?.found === undefined) {
          return `${where}: ok`
        }
        return `${where}: ${outcome.found ? 'found' : 'not found'}${outcome.detail ? ` (${outcome.detail})` : ''}`
      })
      .join('\n')
  )
}

function timeoutFlag(ctx: HandlerContext): number | undefined {
  const raw = getOptionalStringFlag(ctx.flags, 'timeout-ms')
  return raw ? Number(raw) : undefined
}

export const UI_AUTOMATION_HANDLERS: Record<string, CommandHandler> = {
  'ui link': async (ctx) => {
    const target = await linkTarget(ctx)
    const link = formatOrcaUiLink(target, getOptionalStringFlag(ctx.flags, 'env'))
    if (ctx.json) {
      console.log(JSON.stringify({ link, target }, null, 2))
      return
    }
    console.log(link)
  },
  'ui open': async (ctx) => {
    const target = getRequiredStringFlag(ctx.flags, 'target')
    if (!parseUiTargetSpec(target)) {
      throw new RuntimeClientError('invalid_argument', `Not a UI target: ${target}`)
    }
    await sendCommand(ctx, { op: 'open', args: { target }, timeoutMs: timeoutFlag(ctx) })
  },
  'ui ping': async (ctx) => {
    await sendCommand(ctx, { op: 'ping', timeoutMs: timeoutFlag(ctx) })
  }
}
