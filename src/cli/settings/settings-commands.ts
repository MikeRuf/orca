// `orca settings get/set`: one setting at a time over the runtime's own settings RPCs, so a tool
// outside Orca (such as one that keeps a setting the same on every machine) can read and write
// what Settings shows without editing Orca's files behind its back.

import type { CommandHandler } from '../dispatch/dispatch'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'

const MAX_VALUE_BYTES = 1024 * 1024

type SettingsReply = { settings: Record<string, unknown> }

function keyFlag(flags: Map<string, string | boolean>, required: boolean): string | null {
  const key = flags.get('key')
  if (key === undefined && !required) {
    return null
  }
  if (typeof key !== 'string' || !/^[A-Za-z][A-Za-z0-9]{0,79}$/.test(key)) {
    throw new RuntimeClientError('invalid_argument', 'Pass --key <settingName>')
  }
  return key
}

async function readStdin(): Promise<string> {
  if (process.stdin.isTTY) {
    throw new RuntimeClientError(
      'invalid_argument',
      'Pipe the value on stdin, e.g. orca settings set --key name < value.txt'
    )
  }
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of process.stdin) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk))
    size += buffer.length
    if (size > MAX_VALUE_BYTES) {
      throw new RuntimeClientError('invalid_argument', 'The value is larger than 1 MB')
    }
    chunks.push(buffer)
  }
  return Buffer.concat(chunks).toString('utf8')
}

function show(value: unknown): string {
  return typeof value === 'string' ? value : JSON.stringify(value, null, 2)
}

export const SETTINGS_HANDLERS: Record<string, CommandHandler> = {
  'settings get': async ({ client, flags, json }) => {
    const key = keyFlag(flags, false)
    const reply = await client.call<SettingsReply>('settings.get')
    const value = key === null ? reply.result.settings : reply.result.settings[key]
    printResult({ ...reply, result: { key, value: value ?? null } }, json, (r) => show(r.value))
  },
  'settings set': async ({ client, flags, json }) => {
    const key = keyFlag(flags, true)!
    const text = await readStdin()
    let value: unknown = text
    if (flags.get('json-value') === true) {
      try {
        value = JSON.parse(text)
      } catch (error) {
        throw new RuntimeClientError(
          'invalid_argument',
          `--json-value: ${error instanceof Error ? error.message : String(error)}`
        )
      }
    }
    // settings.update is strict: an unknown key or a wrong type is refused by the runtime.
    const reply = await client.call<SettingsReply>('settings.update', { [key]: value })
    printResult(
      { ...reply, result: { key, value: reply.result.settings[key] ?? null } },
      json,
      () => `Saved ${key}.`
    )
  }
}
