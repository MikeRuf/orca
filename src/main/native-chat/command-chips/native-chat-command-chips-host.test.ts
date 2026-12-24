import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  listNativeChatCommandChips,
  runNativeChatCommandChip,
  type NativeChatCommandChipSession
} from './native-chat-command-chips-host'

// The commands are the test's own Node, so the test runs real processes without a shell.
const NODE = process.execPath
let home: string

const session: NativeChatCommandChipSession = {
  sessionId: 'claude-1',
  orcaSessionId: 'orca-1',
  agent: 'claude',
  cwd: '/does/not/exist'
}

function config(entries: unknown[]): string {
  return JSON.stringify({ entries })
}

/** Writes {mode, wait, session} to the state file, the way a tool's "set" command would. */
function setter(stateFile: string, key: string): unknown[] {
  return [
    NODE,
    '-e',
    `const fs=require('fs');const p=${JSON.stringify(stateFile)};const s=fs.existsSync(p)?JSON.parse(fs.readFileSync(p,'utf8')):{};s[${JSON.stringify(key)}]=process.argv[1];if(process.argv[3]!==undefined)s.wait=process.argv[3];s.session=process.argv[2];fs.writeFileSync(p,JSON.stringify(s))`,
    '{choice}',
    '{sessionId}',
    ['{wait}']
  ]
}

function entry(stateFile: string): Record<string, unknown> {
  return {
    id: 'modes',
    label: 'Modes',
    status: {
      // Prints {"mode": ..., "wait": ...} from the state file, or "off" when there is none.
      run: [
        NODE,
        '-e',
        `const fs=require('fs');const p=${JSON.stringify(stateFile)};process.stdout.write(fs.existsSync(p)?fs.readFileSync(p,'utf8'):JSON.stringify({mode:'off'}))`
      ],
      text: '{mode}',
      choice: '{mode}'
    },
    choices: [{ id: 'off' }, { id: 'mike', fields: [{ name: 'wait', type: 'number' }] }],
    run: setter(stateFile, 'mode')
  }
}

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), 'orca-chips-'))
})

afterEach(async () => {
  await rm(home, { recursive: true, force: true })
})

describe('command chips host', () => {
  it('shows no chips without a config', async () => {
    expect(await listNativeChatCommandChips(session, undefined, home)).toEqual({
      status: 'ok',
      chips: []
    })
    expect(await listNativeChatCommandChips(session, '  ', home)).toEqual({
      status: 'ok',
      chips: []
    })
  })

  it('reports an invalid config', async () => {
    const result = await listNativeChatCommandChips(session, '[{"id":"x"}]', home)
    expect(result.status).toBe('invalid')
  })

  it('reads the status, runs a choice, and returns the new status', async () => {
    const state = join(home, 'state.json')
    const text = config([entry(state)])
    const before = await listNativeChatCommandChips(session, text, home)
    expect(before.status === 'ok' && before.chips[0]).toMatchObject({
      statusText: 'off',
      currentChoice: 'off',
      hasDefault: false,
      defaultChoice: null
    })

    const ran = await runNativeChatCommandChip(
      session,
      { chipId: 'modes', choiceId: 'mike', values: { wait: '15', other: 'ignored' } },
      text,
      home
    )
    expect(ran).toMatchObject({
      status: 'ran',
      exitCode: 0,
      chip: { statusText: 'mike', currentChoice: 'mike', values: { wait: '15' } }
    })
    expect(JSON.parse(await readFile(state, 'utf8'))).toEqual({
      mode: 'mike',
      wait: '15',
      session: 'claude-1'
    })
  })

  it('refuses a choice the config does not have', async () => {
    const text = config([entry(join(home, 'state.json'))])
    const ran = await runNativeChatCommandChip(
      session,
      { chipId: 'modes', choiceId: 'rm', values: {} },
      text,
      home
    )
    expect(ran.status).toBe('refused')
    const noDefault = await runNativeChatCommandChip(
      session,
      { chipId: 'modes', choiceId: 'off', values: {}, target: 'default' },
      text,
      home
    )
    expect(noDefault.status).toBe('refused')
  })

  it('sets the default for new chats with the default command', async () => {
    const state = join(home, 'state.json')
    const text = config([
      {
        ...entry(state),
        status: {
          ...(entry(state).status as object),
          run: [
            NODE,
            '-e',
            `const fs=require('fs');const p=${JSON.stringify(state)};process.stdout.write(fs.existsSync(p)?fs.readFileSync(p,'utf8'):JSON.stringify({mode:'off',global_mode:'off'}))`
          ]
        },
        default: { run: setter(state, 'global_mode'), choice: '{global_mode}' }
      }
    ])
    const ran = await runNativeChatCommandChip(
      session,
      { chipId: 'modes', choiceId: 'mike', values: { wait: '5' }, target: 'default' },
      text,
      home
    )
    expect(ran).toMatchObject({
      status: 'ran',
      exitCode: 0,
      chip: { hasDefault: true, defaultChoice: 'mike' }
    })
    expect(JSON.parse(await readFile(state, 'utf8'))).toMatchObject({ global_mode: 'mike' })
  })
})
