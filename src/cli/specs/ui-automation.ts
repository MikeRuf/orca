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
      'A settings id is <pane>[/<row title>], for example general/Theme; the link opens Settings there and highlights the row.',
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
    examples: ['orca ui open workspace:<worktreeId>', "orca ui open 'settings:general/Theme'"]
  },
  {
    path: ['ui', 'ping'],
    summary: 'List the Orca windows showing this runtime',
    usage: 'orca ui ping [--timeout-ms <ms>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'timeout-ms'],
    notes: [WINDOWS_NOTE]
  }
]
