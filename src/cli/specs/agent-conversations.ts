import type { CommandSpec } from '../discovery/command-spec'
import { CLI_GLOBAL_FLAGS as GLOBAL_FLAGS } from '../../shared/cli/cli-argument-boundary'

export const AGENT_CONVERSATION_COMMAND_SPECS: CommandSpec[] = [
  {
    path: ['agent', 'list'],
    summary: 'List agents, chats and terminals, with their Orca session IDs',
    usage: 'orca agent list [--worktree <selector>] [--state <state>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'worktree', 'state'],
    notes: [
      "Lists agents in this Orca host's workspaces: chats and terminal agents alike, each with its `orca_session_id:` ID. A terminal agent shows no ID until it first reports to Orca.",
      'A chat keeps its ID across /clear; a terminal agent gets a new one when /clear starts a new conversation.',
      '--state keeps agents in one state: working, blocked, waiting or done.',
      'Each agent also has a `promptState`, which says whether it can take work: `working`, `idle`, `blocked-on-question` (an open question dialog), `blocked-on-permission` (a permission prompt) or `conversation-missing` (its saved conversation is gone from disk, so it can never take a turn and sends to it are refused). A blocked agent holds whatever is sent to it until someone answers; see `orca agent prompts`.',
      'A chat whose latest turn its provider refused or cut at a usage limit also has `usageLimit`: the `window` (session, weekly, weeklyModel or credits) and `resetsAt` in epoch ms. `orca agent read` shows the same limit where it happened.',
      'To see which agent CLIs are installed and can be launched, use `orca agent installed`.',
      'Agents on other hosts are not listed here; the output names those hosts and the `--environment` that lists them.',
      'A finished terminal agent stays listed as done while asleep, even after Orca restarts, unless it was reopened and slept again before doing anything new. An agent put to sleep mid-turn is not listed. After reopening, a terminal agent reappears only once it reports to Orca (for Codex, on its next turn). `orca agent read <id>` still reads it, except a sleeping WSL agent on Windows.'
    ],
    examples: ['orca agent list --json', 'orca agent list --worktree active --state working']
  },
  {
    path: ['agent', 'show'],
    summary: 'Show where an agent is, by its Orca session ID',
    usage: 'orca agent show <id> [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'id'],
    positionalArgs: ['id'],
    notes: [
      '<id> is the `orca_session_id:` ID from `orca agent list` or Copy Orca Session ID.',
      'An agent resumed in two panes shows both; one that is closed shows none. A listed sleeping terminal agent shows its last state and where it wakes when its workspace is reopened.'
    ],
    examples: ['orca agent show orca_session_id:3540ecf3-47c3-4876-b825-81bf5d6b3595 --json']
  },
  {
    path: ['agent', 'read'],
    summary: 'Read what an agent said, by its Orca session ID',
    usage: 'orca agent read <id> [--limit <n>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'id', 'limit'],
    positionalArgs: ['id'],
    notes: [
      "Reads the conversation, not a terminal screen: a chat's history, or a terminal agent's own transcript. The agent need not be running, and reading never starts it.",
      '--limit is the number of newest entries (default 20, at most 100).',
      'The output can start with a state for the latest turn this history records: `working` means it shows an unfinished turn, so its reply may not be there yet. A terminal agent that exited mid-turn may keep reading `working`; check `orca agent show`. No state means unknown, never done. `orca agent list` and `show` report the last state known to Orca, which may differ.',
      'A terminal agent can be read while Orca knows where its transcript is: while it is open, or asleep in a workspace. On Windows, a sleeping agent that ran in WSL can be read once its tab is reopened.'
    ],
    examples: [
      'orca agent read orca_session_id:3540ecf3-47c3-4876-b825-81bf5d6b3595 --limit 10',
      'orca agent read orca_session_id:3540ecf3-47c3-4876-b825-81bf5d6b3595 --json'
    ]
  },
  {
    path: ['agent', 'prompts'],
    aliases: [['agent', 'prompt']],
    summary: 'Show the question dialog or permission prompt a chat is waiting on',
    usage: 'orca agent prompts <id> [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'id', 'session'],
    positionalArgs: ['id'],
    notes: [
      "Lists what the chat has open right now: a question dialog with each question's numbered options, or a permission prompt with the tool and what it asked to do. Reading changes nothing and never wakes the agent.",
      '`promptState` is `blocked-on-question`, `blocked-on-permission`, `working`, `idle` or `conversation-missing`. Work handed to a blocked chat waits behind the prompt; a `conversation-missing` chat refuses it.',
      'Chats only: a terminal agent draws its dialog on its terminal, so use `orca terminal read` there.',
      'Answer a question dialog with `orca agent answer`, or close it with `orca agent dismiss`. Permission prompts are listed only; a person answers them in the chat.'
    ],
    examples: ['orca agent prompts orca_session_id:3540ecf3-47c3-4876-b825-81bf5d6b3595 --json']
  },
  {
    path: ['agent', 'answer'],
    summary: "Answer another chat's open question dialog",
    usage:
      'orca agent answer <id> --answer <[question=]option> [--answer ...] [--other <[question=]text>] [--by <name>] [--prompt <promptId>] [--json]',
    allowedFlags: [
      ...GLOBAL_FLAGS,
      'id',
      'session',
      'answer',
      'other',
      'question',
      'option',
      'by',
      'prompt'
    ],
    positionalArgs: ['id'],
    repeatableFlags: ['answer', 'other', 'question', 'option'],
    notes: [
      "--answer picks one option by its label or its number from `orca agent prompts`. A dialog with several questions needs the question number first: `--answer '1=Tabs' --answer 2=1`. Repeat it for a multi-select question.",
      '`--question <n> --option <label or number>` is the same pick written as two flags; repeat the pair for each question. `--session <id>` is accepted in place of the positional ID.',
      "--other types an answer of your own where the question allows one: `--other '2=Use the staging key'`.",
      'The whole dialog is answered at once, so give an answer for every question that is not optional. A bad pick changes nothing.',
      "The chat's transcript records who answered. From a chat on this host that is the calling chat, by its name; --by names it differently (such as the person or agent you answer for). An agent cannot answer its own prompt.",
      '--prompt names one prompt when the chat has several open.',
      "Works across paired hosts with `--environment`, under that pairing's name. Permission prompts are refused."
    ],
    examples: [
      "orca agent answer orca_session_id:3540ecf3-47c3-4876-b825-81bf5d6b3595 --answer '1=Pull from Stripe' --answer 2=1 --by executive"
    ]
  },
  {
    path: ['agent', 'dismiss'],
    summary: "Close another chat's open question dialog without answering",
    usage: 'orca agent dismiss <id> [--by <name>] [--prompt <promptId>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'id', 'session', 'by', 'prompt'],
    positionalArgs: ['id'],
    notes: [
      'Same as the Dismiss button on the dialog: the agent is told nobody answered and ends its turn, so it can take the work waiting behind the prompt.',
      "The chat's transcript records who dismissed it, as `orca agent answer` does. Permission prompts are refused."
    ],
    examples: [
      'orca agent dismiss orca_session_id:3540ecf3-47c3-4876-b825-81bf5d6b3595 --by executive'
    ]
  },
  {
    path: ['agent', 'send'],
    aliases: [['agent', 'continue']],
    summary: 'Send a message into another chat, which starts a turn in it',
    usage: 'orca agent send <id> (--message <text> | --message-file <path>) [--by <name>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'id', 'session', 'message', 'message-file', 'by'],
    positionalArgs: ['id'],
    notes: [
      "The message arrives as the person's own relayed words, so it starts a turn even in a chat that is idle or whose last turn failed. Mail from `orchestration send` waits behind a failed turn; this is how to wake that chat, and its held mail is delivered with the turn.",
      'A chat that is working, or held by an open prompt, queues the message until that turn ends. The result says `sent` or `queued`.',
      'When the provider refuses the turn at a usage limit, the command fails with `agent_usage_limit` and names the limit and its reset. The message stays in the chat, so do not send it again: move the chat to another account, or continue it after the reset.',
      'The text the agent reads starts with a line naming the command and the sender: the calling chat by its name, or --by. An agent cannot send to its own chat.',
      'Use it when the person or your coordinator asked you to speak for them. For agent-to-agent mail, use `orca orchestration send`.',
      'Chats only; a terminal agent takes `orca terminal send`. Works across paired hosts with `--environment`.'
    ],
    examples: [
      "orca agent send orca_session_id:3540ecf3-47c3-4876-b825-81bf5d6b3595 --message 'Orca restarted and closed your dialog. Your answers are in the mail that follows.' --by executive"
    ]
  },
  {
    path: ['agent', 'fork'],
    summary: "Fork a chat's conversation into a new chat in a tab beside it",
    usage:
      'orca agent fork <id> [--name <tab name>] [--prompt <text> | --prompt-file <path>] [--turns-back <n>] [--focus] [--by <name>] [--json]',
    allowedFlags: [
      ...GLOBAL_FLAGS,
      'id',
      'from',
      'name',
      'prompt',
      'prompt-file',
      'turns-back',
      'focus',
      'before-open-prompt',
      'surface',
      'by'
    ],
    positionalArgs: ['id'],
    booleanFlags: ['focus', 'before-open-prompt'],
    notes: [
      "The new chat holds a copy of the original's conversation through its newest finished turn. A turn that is still running is left out, and that is the turn holding an open question or permission prompt: the fork starts from just before the question, free to work while the original waits. The original is not touched.",
      '--turns-back <n> ends the copy n finished turns earlier. The result shows the start of the response the copy ends with.',
      '--name names the new tab (default: the original name with "(fork)"). The tab opens beside the original without taking focus; --focus switches to it.',
      '--prompt sends the new chat its first message, marked as coming from the caller or --by. Without it the fork waits at rest until `orca agent send`.',
      '`--from <id>` is accepted in place of the positional ID. `--before-open-prompt` and `--surface chat` are accepted and change nothing: both are what the command always does.',
      'Runs on the host that holds the original, and the fork lives there; reach a paired host with `--environment`. Claude and Codex chats fork at any finished turn; other agents only at the newest.'
    ],
    examples: [
      "orca agent fork orca_session_id:3540ecf3-47c3-4876-b825-81bf5d6b3595 --name 'sales stand-in' --prompt 'Stand in for the original while it waits on its question: answer status questions only.' --by executive --json"
    ]
  },
  {
    path: ['agent', 'close'],
    summary: "Close another chat's tab the way its close button does",
    usage: 'orca agent close <id> [--by <name>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'id', 'session', 'by'],
    positionalArgs: ['id'],
    notes: [
      'Stops the chat process and removes its tab; the conversation record stays, so it can be reopened from history. A turn in progress is cut off, so check `orca agent list --json` first: close a chat that is `working` only when that is the point.',
      'An agent cannot close its own chat. The result names who closed it: the calling chat by its name, or --by.',
      '`--session <id>` is accepted in place of the positional ID, and either takes the Orca session ID or a `worktree ps --json` paneKey.',
      'Chats only; a terminal agent takes `orca terminal close`. Works across paired hosts with `--environment`.'
    ],
    examples: [
      'orca agent close orca_session_id:3540ecf3-47c3-4876-b825-81bf5d6b3595 --by executive --json'
    ]
  }
]
