import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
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

async function writeConfig(entries: unknown[]): Promise<void> {
  await mkdir(join(home, '.claude'), { recursive: true })
  await writeFile(join(home, '.claude', 'orca-chat-commands.json'), JSON.stringify({ entries }))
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
    run: [
      NODE,
      '-e',
      `require('fs').writeFileSync(${JSON.stringify(stateFile)},JSON.stringify({mode:process.argv[1],wait:process.argv[3]??null,session:process.argv[2]}))`,
      '{choice}',
      '{sessionId}',
      ['{wait}']
    ]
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
    expect(await listNativeChatCommandChips(session, home)).toEqual({ status: 'ok', chips: [] })
  })

  it('reports an invalid config with its path', async () => {
    await mkdir(join(home, '.claude'))
    await writeFile(join(home, '.claude', 'orca-chat-commands.json'), '[{"id":"x"}]')
    const result = await listNativeChatCommandChips(session, home)
    expect(result.status).toBe('invalid')
  })

  it('reads the status, runs a choice, and returns the new status', async () => {
    const state = join(home, 'state.json')
    await writeConfig([entry(state)])
    const before = await listNativeChatCommandChips(session, home)
    expect(before.status === 'ok' && before.chips[0]).toMatchObject({
      statusText: 'off',
      currentChoice: 'off'
    })

    const ran = await runNativeChatCommandChip(
      session,
      { chipId: 'modes', choiceId: 'mike', values: { wait: '15', other: 'ignored' } },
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
    await writeConfig([entry(join(home, 'state.json'))])
    const ran = await runNativeChatCommandChip(
      session,
      { chipId: 'modes', choiceId: 'rm', values: {} },
      home
    )
    expect(ran.status).toBe('refused')
  })
})
