import { describe, expect, it } from 'vitest'
import {
  buildNativeChatCommandChipArgv,
  nativeChatCommandChipApplies,
  nativeChatCommandChipRunValues,
  parseNativeChatCommandChipsConfig
} from './native-chat-command-chips'

const SURVEYS = {
  id: 'surveys',
  label: 'Surveys',
  agents: ['claude'],
  platforms: ['linux'],
  status: { run: ['tool', 'show', '{sessionId}'], text: '{mode}', choice: '{mode}' },
  choices: [
    { id: 'off' },
    {
      id: 'mike-ai',
      fields: [
        { name: 'wait', type: 'number' },
        { name: 'instructions', type: 'textarea' }
      ]
    }
  ],
  run: ['~/bin/tool', 'set', '{choice}', ['--wait', '{wait}'], ['--instructions', '{instructions}']]
}

describe('command chip config', () => {
  it('accepts an array or {entries} and fills defaults', () => {
    const fromArray = parseNativeChatCommandChipsConfig(JSON.stringify([SURVEYS]))
    const fromObject = parseNativeChatCommandChipsConfig(JSON.stringify({ entries: [SURVEYS] }))
    expect(fromObject).toEqual(fromArray)
    expect(fromArray.entries[0]!.choices[0]).toEqual({ id: 'off', label: 'off', fields: [] })
    expect(fromArray.entries[0]!.choices[1]!.fields[0]!.label).toBe('wait')
  })

  it('reads an optional default and treats blank text as no chips', () => {
    const parsed = parseNativeChatCommandChipsConfig(
      JSON.stringify([
        { ...SURVEYS, default: { run: ['tool', 'set', '{choice}', '--global'], choice: '{g}' } }
      ])
    )
    expect(parsed.entries[0]!.default).toEqual({
      run: ['tool', 'set', '{choice}', '--global'],
      choice: '{g}'
    })
    expect(() =>
      parseNativeChatCommandChipsConfig(JSON.stringify([{ ...SURVEYS, default: { run: [] } }]))
    ).toThrow(/default.run/)
    expect(parseNativeChatCommandChipsConfig('')).toEqual({ entries: [] })
  })

  it('rejects duplicate ids, reserved field names and bad JSON', () => {
    expect(() => parseNativeChatCommandChipsConfig(JSON.stringify([SURVEYS, SURVEYS]))).toThrow(
      /twice/
    )
    const reserved = { ...SURVEYS, choices: [{ id: 'x', fields: [{ name: 'sessionId' }] }] }
    expect(() => parseNativeChatCommandChipsConfig(JSON.stringify([reserved]))).toThrow(/usable/)
    expect(() => parseNativeChatCommandChipsConfig('{')).toThrow(/JSON/)
  })
})

describe('buildNativeChatCommandChipArgv', () => {
  it('drops a group whose field is empty and expands ~/', () => {
    const argv = buildNativeChatCommandChipArgv(
      SURVEYS.run,
      { choice: 'mike-ai', wait: '30', instructions: '  ' },
      '/home/u'
    )
    expect(argv).toEqual(['/home/u/bin/tool', 'set', 'mike-ai', '--wait', '30'])
  })

  it('keeps a value with spaces as one argument', () => {
    const argv = buildNativeChatCommandChipArgv(['x', ['--i', '{i}']], { i: 'a b; rm -rf /' }, '/h')
    expect(argv).toEqual(['x', '--i', 'a b; rm -rf /'])
  })
})

describe('run values and applicability', () => {
  const config = parseNativeChatCommandChipsConfig(JSON.stringify([SURVEYS]))
  const entry = config.entries[0]!
  it('keeps only the choice fields and checks numbers', () => {
    const choice = entry.choices[1]!
    expect(nativeChatCommandChipRunValues(choice, { wait: '5', other: 'no' })).toEqual({
      wait: '5'
    })
    expect(() => nativeChatCommandChipRunValues(choice, { wait: 'soon' })).toThrow(/number/)
  })
  it('filters by agent and platform', () => {
    expect(nativeChatCommandChipApplies(entry, 'claude', 'linux')).toBe(true)
    expect(nativeChatCommandChipApplies(entry, 'codex', 'linux')).toBe(false)
    expect(nativeChatCommandChipApplies(entry, 'claude', 'win32')).toBe(false)
  })
})
