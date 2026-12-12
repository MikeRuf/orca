import type { CommandHandler, HandlerContext } from '../dispatch/dispatch'
import {
  getOptionalNumberFlag,
  getOptionalPositiveIntegerFlag,
  getOptionalStringFlag,
  getRequiredStringFlag
} from '../arguments/flags'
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

type AnswerText = (result: unknown) => string

function describeOutcome(result: unknown): string {
  const outcome = result as { found?: boolean; detail?: string; cleared?: number } | undefined
  if (outcome?.found === undefined) {
    return outcome?.cleared === undefined ? 'ok' : `cleared ${outcome.cleared}`
  }
  return `${outcome.found ? 'found' : 'not found'}${outcome.detail ? ` (${outcome.detail})` : ''}`
}

/** Sends one command to every window; each answer prints under its window, or as JSON with --json. */
export async function sendCommand(
  ctx: HandlerContext,
  params: UiAutomationCommandParams,
  answerText: AnswerText = describeOutcome
): Promise<void> {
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
          return `${where}: error ${answer.error?.code ?? 'unknown'}${answer.error?.message && answer.error.message !== answer.error.code ? `: ${answer.error.message}` : ''}`
        }
        const text = answerText(answer.result)
        return text.includes('\n') ? `${where}:\n${text}` : `${where}: ${text}`
      })
      .join('\n')
  )
  // A script needs to tell "no window could do it" from success; one window doing it is enough.
  const succeeded = response.result.answers.some(
    (answer) => answer.ok && (answer.result as { found?: boolean } | undefined)?.found !== false
  )
  if (!succeeded) {
    process.exitCode = 1
  }
}

type InspectTab = { label: string; type: string; target: string; active?: boolean; shown?: boolean }
type Inspect = {
  view: string
  workspace: { id: string; name: string | null; link: string } | null
  tabs: InspectTab[]
  rightPanel: string | null
  marks: number
}

function inspectText(result: unknown): string {
  const ui = result as Inspect
  const lines = [
    `  view: ${ui.view}`,
    ui.workspace
      ? `  workspace: ${ui.workspace.name ?? ui.workspace.id}  ${ui.workspace.link}`
      : '  workspace: none',
    ...ui.tabs.map(
      (tab) =>
        `  ${tab.active ? '*' : tab.shown ? '+' : ' '} ${tab.type} "${tab.label}"  ${tab.target}`
    ),
    `  right panel: ${ui.rightPanel ?? 'closed'}`,
    `  marks: ${ui.marks}`
  ]
  return lines.join('\n')
}

export function timeoutFlag(ctx: HandlerContext): number | undefined {
  return getOptionalPositiveIntegerFlag(ctx.flags, 'timeout-ms')
}

function targetFlag(ctx: HandlerContext): string {
  const target = getRequiredStringFlag(ctx.flags, 'target')
  if (!parseUiTargetSpec(target)) {
    throw new RuntimeClientError('invalid_argument', `Not a UI target: ${target}`)
  }
  return target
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
    const target = targetFlag(ctx)
    await sendCommand(ctx, { op: 'open', args: { target }, timeoutMs: timeoutFlag(ctx) })
  },
  'ui highlight': async (ctx) => {
    const forSeconds = getOptionalNumberFlag(ctx.flags, 'for')
    if (forSeconds !== undefined && forSeconds <= 0) {
      throw new RuntimeClientError('invalid_argument', '--for takes a number of seconds above 0')
    }
    const args = {
      target: targetFlag(ctx),
      note: getOptionalStringFlag(ctx.flags, 'note'),
      add: ctx.flags.get('add') === true,
      untilClick: ctx.flags.get('until-click') === true,
      forSeconds
    }
    await sendCommand(ctx, { op: 'highlight', args, timeoutMs: timeoutFlag(ctx) })
  },
  'ui clear': async (ctx) => {
    await sendCommand(ctx, { op: 'clear', timeoutMs: timeoutFlag(ctx) })
  },
  'ui inspect': async (ctx) => {
    await sendCommand(ctx, { op: 'inspect', timeoutMs: timeoutFlag(ctx) }, inspectText)
  },
  'ui ping': async (ctx) => {
    await sendCommand(ctx, { op: 'ping', timeoutMs: timeoutFlag(ctx) })
  }
}
