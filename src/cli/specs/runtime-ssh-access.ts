import type { CommandSpec } from '../discovery/command-spec'
import { LOCAL_COMMAND_FLAGS } from '../arguments/args'

const SELECTOR_NOTE =
  '--environment names a paired Orca server saved on this machine (see `orca environment list`); it is a selector here, not a routing flag.'
const DESKTOP_NOTE =
  'Runs on this machine’s Orca desktop app, the same action as Connect through SSH… in Settings > Remote Orca Servers. A runtime without the SSH registry (headless `orca serve`) refuses it.'

export const RUNTIME_SSH_ACCESS_COMMAND_SPECS: CommandSpec[] = [
  {
    path: ['environment', 'ssh-link'],
    summary: 'Reach a paired Orca server through one of this machine’s SSH hosts',
    usage:
      'orca environment ssh-link --environment <selector> --ssh-host <name|id> [--port <n>] [--json]',
    allowedFlags: [...LOCAL_COMMAND_FLAGS, 'environment', 'ssh-host', 'port'],
    notes: [
      'Orca opens and keeps the SSH tunnel itself, with the SSH host’s saved credentials, so the server needs no port open to the network and no hand-made tunnel.',
      '--ssh-host is an SSH host from `orca host list`, by name or id. It must have no projects, terminals or port forwards of its own, and can carry one server.',
      '--port is the port the server listens on at the far end of the SSH connection (default 6768).',
      SELECTOR_NOTE,
      DESKTOP_NOTE
    ],
    examples: ['orca environment ssh-link --environment build-box --ssh-host build-box-ssh']
  },
  {
    path: ['environment', 'ssh-unlink'],
    summary: 'Stop reaching a paired Orca server through SSH and use its saved address again',
    usage: 'orca environment ssh-unlink --environment <selector> [--json]',
    allowedFlags: [...LOCAL_COMMAND_FLAGS, 'environment'],
    notes: [SELECTOR_NOTE, DESKTOP_NOTE]
  }
]
