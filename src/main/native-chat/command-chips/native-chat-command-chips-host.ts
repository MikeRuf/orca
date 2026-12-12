// Runs a composer chip's commands on the chat's own host: no shell, in the chat's folder, with the
// chat's agent session id. The renderer sends only an entry id, a choice id and field values; the
// commands themselves come from the config file on this host, so a page cannot run anything else.

import { execFile } from 'node:child_process'
import { readFile, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import {
  buildNativeChatCommandChipArgv,
  expandNativeChatCommandChipTemplate,
  NATIVE_CHAT_COMMAND_CHIPS_FILE,
  nativeChatCommandChipApplies,
  nativeChatCommandChipRunValues,
  parseNativeChatCommandChipsConfig,
  type NativeChatCommandChipEntry,
  type NativeChatCommandChipRunResult,
  type NativeChatCommandChipsConfig,
  type NativeChatCommandChipsResult,
  type NativeChatCommandChipView
} from '../../../shared/native-chat/command-chips/native-chat-command-chips'

const RUN_TIMEOUT_MS = 20_000
const MAX_OUTPUT_CHARS = 4000

/** What the commands may name about the chat. */
export type NativeChatCommandChipSession = {
  /** The agent's own session id (Claude's), which tools such as survey_hook key on. */
  sessionId: string
  orcaSessionId: string
  agent: string
  cwd: string
}

export function nativeChatCommandChipsConfigPath(home = homedir()): string {
  return join(home, NATIVE_CHAT_COMMAND_CHIPS_FILE)
}

async function readConfig(
  path: string
): Promise<NativeChatCommandChipsConfig | null | { invalid: string }> {
  let text: string
  try {
    text = await readFile(path, 'utf-8')
  } catch {
    return null
  }
  try {
    return parseNativeChatCommandChipsConfig(text)
  } catch (error) {
    return { invalid: error instanceof Error ? error.message : String(error) }
  }
}

type Ran = { exitCode: number; stdout: string; stderr: string }

async function runArgv(
  argv: string[],
  cwd: string,
  env: Record<string, string> | undefined,
  home: string
): Promise<Ran> {
  // A chat whose folder is gone still gets its chip; the tool decides what the folder means.
  const folder = await stat(cwd).then(
    (info) => (info.isDirectory() ? cwd : home),
    () => home
  )
  const extra = Object.fromEntries(
    Object.entries(env ?? {}).map(([key, value]) => [
      key,
      value.startsWith('~/') ? join(home, value.slice(2)) : value
    ])
  )
  return new Promise((resolve) => {
    execFile(
      argv[0],
      argv.slice(1),
      {
        cwd: folder,
        env: { ...process.env, ...extra },
        timeout: RUN_TIMEOUT_MS,
        maxBuffer: 1024 * 1024,
        windowsHide: true
      },
      (error, stdout, stderr) => {
        const code =
          error && typeof (error as NodeJS.ErrnoException).code === 'number'
            ? Number((error as NodeJS.ErrnoException).code)
            : error
              ? 1
              : 0
        resolve({
          exitCode: code,
          stdout: String(stdout ?? ''),
          stderr: String(stderr ?? '') || (error && code !== 0 && !stderr ? error.message : '')
        })
      }
    )
  })
}

function clip(text: string): string {
  const trimmed = text.trim()
  return trimmed.length > MAX_OUTPUT_CHARS ? `${trimmed.slice(0, MAX_OUTPUT_CHARS)}…` : trimmed
}

function sessionValues(session: NativeChatCommandChipSession): Record<string, string> {
  return {
    sessionId: session.sessionId,
    orcaSessionId: session.orcaSessionId,
    agent: session.agent,
    cwd: session.cwd
  }
}

async function viewOf(
  item: NativeChatCommandChipEntry,
  session: NativeChatCommandChipSession,
  home: string
): Promise<NativeChatCommandChipView> {
  const base: NativeChatCommandChipView = {
    id: item.id,
    label: item.label,
    ...(item.icon ? { icon: item.icon } : {}),
    choices: item.choices,
    statusText: null,
    currentChoice: null,
    values: {}
  }
  if (!item.status) {
    return base
  }
  const ran = await runArgv(
    buildNativeChatCommandChipArgv(item.status.run, sessionValues(session), home),
    session.cwd,
    item.env,
    home
  )
  if (ran.exitCode !== 0) {
    return { ...base, statusError: clip(ran.stderr || ran.stdout) || `exit ${ran.exitCode}` }
  }
  let parsed: Record<string, unknown>
  try {
    const value: unknown = JSON.parse(ran.stdout)
    parsed = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}
  } catch {
    // Plain text output: the whole of it is the status.
    return { ...base, statusText: clip(ran.stdout).split('\n')[0] || null }
  }
  const values: Record<string, string> = {}
  for (const choice of item.choices) {
    for (const f of choice.fields) {
      const value = parsed[f.name]
      if (value !== undefined && value !== null && typeof value !== 'object') {
        values[f.name] = String(value)
      }
    }
  }
  const choice = item.status.choice
    ? expandNativeChatCommandChipTemplate(item.status.choice, parsed)
    : ''
  return {
    ...base,
    statusText: item.status.text
      ? expandNativeChatCommandChipTemplate(item.status.text, parsed)
      : null,
    currentChoice: item.choices.some((c) => c.id === choice) ? choice : null,
    values
  }
}

/** The chips for one chat, each with its current status. */
export async function listNativeChatCommandChips(
  session: NativeChatCommandChipSession,
  home = homedir()
): Promise<NativeChatCommandChipsResult> {
  const config = await readConfig(nativeChatCommandChipsConfigPath(home))
  if (config === null) {
    return { status: 'ok', chips: [] }
  }
  if ('invalid' in config) {
    return {
      status: 'invalid',
      message: `${nativeChatCommandChipsConfigPath(home)}: ${config.invalid}`
    }
  }
  const entries = config.entries.filter((item) =>
    nativeChatCommandChipApplies(item, session.agent, process.platform)
  )
  return { status: 'ok', chips: await Promise.all(entries.map((e) => viewOf(e, session, home))) }
}

/** Run one entry's command for a choice and the values typed into its fields. */
export async function runNativeChatCommandChip(
  session: NativeChatCommandChipSession,
  request: { chipId: string; choiceId: string; values: Record<string, string> },
  home = homedir()
): Promise<NativeChatCommandChipRunResult> {
  const config = await readConfig(nativeChatCommandChipsConfigPath(home))
  if (config === null || 'invalid' in config) {
    return {
      status: 'refused',
      message: config === null ? 'No chip config on this host' : config.invalid
    }
  }
  const item = config.entries.find(
    (e) =>
      e.id === request.chipId && nativeChatCommandChipApplies(e, session.agent, process.platform)
  )
  const choice = item?.choices.find((c) => c.id === request.choiceId)
  if (!item || !choice) {
    return { status: 'refused', message: 'That choice is no longer in the chip config' }
  }
  let values: Record<string, string>
  try {
    values = nativeChatCommandChipRunValues(choice, request.values)
  } catch (error) {
    return { status: 'refused', message: error instanceof Error ? error.message : String(error) }
  }
  const argv = buildNativeChatCommandChipArgv(
    item.run,
    { ...values, ...sessionValues(session), choice: choice.id },
    home
  )
  const ran = await runArgv(argv, session.cwd, item.env, home)
  return {
    status: 'ran',
    exitCode: ran.exitCode,
    output: clip([ran.stdout, ran.stderr].filter((part) => part.trim()).join('\n')),
    chip: await viewOf(item, session, home)
  }
}
