// `orca ui settings`: Settings rows with links, and reads and writes of the settings the Orca window
// itself uses (most of them are per window, so they go through the window, not the server).
import type { CommandHandler, HandlerContext } from '../dispatch/dispatch'
import { getOptionalStringFlag, getRequiredStringFlag } from '../arguments/flags'
import { RuntimeClientError } from '../runtime/connection/types'
import { sendCommand, timeoutFlag } from './ui-automation'

type SettingsRow = { pane: string; title: string; description?: string; link: string }

function rowsText(result: unknown): string {
  const { rows, truncated } = result as { rows: SettingsRow[]; truncated: boolean }
  if (rows.length === 0) {
    return 'no matching rows'
  }
  const lines = rows.map((row) => `  ${row.pane} / ${row.title}  ${row.link}`)
  return [...lines, ...(truncated ? ['  (more rows; narrow with --find)'] : [])].join('\n')
}

function valuesText(result: unknown): string {
  const { values } = result as { values: Record<string, unknown> }
  return Object.entries(values)
    .map(([key, value]) => `  ${key} = ${JSON.stringify(value)}`)
    .join('\n')
}

function setText(result: unknown): string {
  const { key, before, after } = result as { key: string; before: unknown; after: unknown }
  return `${key}: ${JSON.stringify(before)} -> ${JSON.stringify(after)}`
}

// JSON when it parses (true, 14, null, ["a"]), otherwise the text itself, so `set theme dark` works.
function parseValue(raw: string): unknown {
  try {
    return JSON.parse(raw)
  } catch {
    return raw
  }
}

function keysFlag(ctx: HandlerContext): string[] {
  const raw = getOptionalStringFlag(ctx.flags, 'key')
  return raw ? raw.split(',').map((key) => key.trim()).filter(Boolean) : []
}

export const UI_SETTINGS_HANDLERS: Record<string, CommandHandler> = {
  'ui settings rows': async (ctx) => {
    const find = getOptionalStringFlag(ctx.flags, 'find')
    await sendCommand(
      ctx,
      { op: 'settingsRows', args: find ? { find } : {}, timeoutMs: timeoutFlag(ctx) },
      rowsText
    )
  },
  'ui settings get': async (ctx) => {
    await sendCommand(
      ctx,
      { op: 'settingsGet', args: { keys: keysFlag(ctx) }, timeoutMs: timeoutFlag(ctx) },
      valuesText
    )
  },
  'ui settings set': async (ctx) => {
    const key = getRequiredStringFlag(ctx.flags, 'key')
    const raw = ctx.flags.get('value')
    if (typeof raw !== 'string') {
      throw new RuntimeClientError('invalid_argument', 'orca ui settings set <key> <value>')
    }
    await sendCommand(
      ctx,
      { op: 'settingsSet', args: { key, value: parseValue(raw) }, timeoutMs: timeoutFlag(ctx) },
      setText
    )
  }
}
