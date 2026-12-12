import type { CommandSpec } from '../discovery/command-spec'
import { CLI_GLOBAL_FLAGS as GLOBAL_FLAGS } from '../../shared/cli/cli-argument-boundary'

const TARGETS_NOTE =
  'Targets: chat:<sessionId>, workspace:<worktreeId>, tab:<tabId>, history:<sessionId>, settings:<pane>[/<row title>], css:<selector>, or any orca:// UI link.'
const WINDOWS_NOTE =
  'Runs in every Orca window showing this runtime, including paired desktops of a headless server; each window answers. No window answering is the error no_ui_window.'

export const UI_AUTOMATION_COMMAND_SPECS: CommandSpec[] = [
  {
    path: ['ui', 'link'],
    summary: 'Print an orca:// link to a chat, workspace, tab, Session History entry or setting',
    usage:
      'orca ui link <chat|workspace|tab|history|settings> [id] [--env <environmentId>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'kind', 'id', 'env', 'worktree'],
    positionalArgs: ['kind', 'id'],
    notes: [
      'Without an id, chat and history name the calling Orca chat and workspace names the current workspace.',
      'A settings id is <pane>[/<row title>], for example appearance/Theme; the link opens Settings there and highlights the row.',
      'Links are clickable in Orca chats and, on installs that register orca://, from any app.'
    ],
    examples: [
      'orca ui link chat',
      'orca ui link workspace',
      "orca ui link settings 'appearance/Theme'"
    ]
  },
  {
    path: ['ui', 'open'],
    summary: 'Take the Orca window to a chat, workspace, tab, Session History entry or setting',
    usage: 'orca ui open <target> [--timeout-ms <ms>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'target', 'timeout-ms'],
    positionalArgs: ['target'],
    notes: [TARGETS_NOTE, WINDOWS_NOTE],
    examples: ['orca ui open workspace:<worktreeId>', "orca ui open 'settings:appearance/Theme'"]
  },
  {
    path: ['ui', 'highlight'],
    summary: 'Ring a chat, workspace row, tab, Session History entry, setting or element, with a note',
    usage:
      'orca ui highlight <target> [--note <text>] [--add] [--until-click] [--for <seconds>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'target', 'note', 'add', 'until-click', 'for', 'timeout-ms'],
    booleanFlags: ['add', 'until-click'],
    positionalArgs: ['target'],
    notes: [
      TARGETS_NOTE,
      'A new mark replaces the old ones unless --add is given. A mark stays until replaced, cleared or its element is clicked; --for fades it after that many seconds.',
      '--until-click dims the rest of the window until the marked element is clicked; use it only when Mike must act there.',
      'A target that is not on screen (another workspace, a closed panel, a history row scrolled away) is opened first.',
      WINDOWS_NOTE
    ],
    examples: [
      "orca ui highlight workspace:<worktreeId> --note 'The build broke here'",
      "orca ui highlight 'settings:appearance/Theme' --note 'Pick Dark' --until-click",
      'orca ui highlight history:<sessionId> --add --for 30'
    ]
  },
  {
    path: ['ui', 'clear'],
    summary: 'Take down every mark drawn by orca ui highlight',
    usage: 'orca ui clear [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'timeout-ms'],
    notes: [WINDOWS_NOTE]
  },
  {
    path: ['ui', 'inspect'],
    summary: 'Show what each Orca window shows: view, workspace, tabs, right panel and marks',
    usage: 'orca ui inspect [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'timeout-ms'],
    notes: [
      'Each tab prints with a target for orca ui open and orca ui highlight; * is the focused tab, + a tab shown in another split.',
      WINDOWS_NOTE
    ]
  },
  {
    path: ['ui', 'ping'],
    summary: 'List the Orca windows showing this runtime',
    usage: 'orca ui ping [--timeout-ms <ms>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'timeout-ms'],
    notes: [WINDOWS_NOTE]
  },
  {
    path: ['ui', 'settings', 'rows'],
    summary: 'List Settings rows, each with an orca:// link that opens Settings there and highlights it',
    usage: 'orca ui settings rows [--find <text>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'find', 'timeout-ms'],
    notes: [
      '--find matches row titles, descriptions, keywords and pane names, case-insensitively.',
      'Each row also prints as a target for orca ui open and orca ui highlight (settings:<pane>/<title>).',
      WINDOWS_NOTE
    ],
    examples: ['orca ui settings rows --find theme']
  },
  {
    path: ['ui', 'settings', 'get'],
    summary: "Print the settings an Orca window holds, or the named keys",
    usage: 'orca ui settings get [key[,key...]] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'key', 'timeout-ms'],
    positionalArgs: ['key'],
    notes: [
      'Reads through a window, so it also covers settings the window owns; orca settings get reads the runtime.',
      'Keys are the stored names (theme, terminalFontSize), not the row titles; a full listing hides values that may hold credentials unless the key is named.',
      WINDOWS_NOTE
    ],
    examples: ['orca ui settings get theme', 'orca ui settings get']
  },
  {
    path: ['ui', 'settings', 'set'],
    summary: "Change one of the Orca window's settings",
    usage: 'orca ui settings set <key> <value> [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'key', 'value', 'timeout-ms'],
    positionalArgs: ['key', 'value'],
    notes: [
      'Saves through a window, so it also covers settings the window owns; orca settings set writes the runtime.',
      'The value is JSON when it parses (true, 14, null, ["a"]) and plain text otherwise.',
      "Only existing keys, and only the type the key already holds; the window saves it the way the Settings page does and prints the value before and after.",
      WINDOWS_NOTE
    ],
    examples: ['orca ui settings set theme dark', 'orca ui settings set terminalFontSize 15']
  }
]
