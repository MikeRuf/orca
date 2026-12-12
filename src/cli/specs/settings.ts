import type { CommandSpec } from '../discovery/command-spec'
import { CLI_GLOBAL_FLAGS as GLOBAL_FLAGS } from '../../shared/cli/cli-argument-boundary'

export const SETTINGS_COMMAND_SPECS: CommandSpec[] = [
  {
    path: ['settings', 'get'],
    summary: 'Print one setting of the answering Orca runtime, or all of them',
    usage: 'orca settings get [--key <name>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'key'],
    notes: [
      'A text setting prints as is; any other value prints as JSON. Without --key, prints every setting the runtime reports.'
    ],
    examples: ['orca settings get --key nativeChatCommandChips', 'orca settings get --json']
  },
  {
    path: ['settings', 'set'],
    summary: 'Save one setting of the answering Orca runtime, with the value read from stdin',
    usage: 'orca settings set --key <name> [--json-value] [--json] < value',
    allowedFlags: [...GLOBAL_FLAGS, 'key', 'json-value'],
    notes: [
      'The value is the whole of stdin, as text. With --json-value it is parsed as JSON first, for settings that hold a number, a boolean, a list or an object.',
      'The runtime checks the key and the type, the same as a change made in Settings, and windows showing Settings update.'
    ],
    examples: [
      'orca settings set --key nativeChatCommandChips < chips.json',
      "printf '30' | orca settings set --key nativeChatIdleStopMinutes --json-value"
    ]
  }
]
