import { describe, expect, it } from 'vitest'
import {
  cleanLook,
  DEFAULT_HOST_HEADER_SIZE,
  mixHex,
  normalizeHexColor,
  parseHostSectionAppearance,
  presetLook,
  readableTextColor
} from './host-section-appearance'

describe('normalizeHexColor', () => {
  it('accepts short and long hex, rejects anything else', () => {
    expect(normalizeHexColor('#ABC')).toBe('#aabbcc')
    expect(normalizeHexColor(' #1E40AF ')).toBe('#1e40af')
    expect(normalizeHexColor('blue')).toBeUndefined()
    expect(normalizeHexColor('url(x)')).toBeUndefined()
    expect(normalizeHexColor(42)).toBeUndefined()
  })
})

describe('colors', () => {
  it('mixes toward the second color', () => {
    expect(mixHex('#000000', '#ffffff', 0)).toBe('#000000')
    expect(mixHex('#000000', '#ffffff', 1)).toBe('#ffffff')
    expect(mixHex('#000000', '#ffffff', 0.5)).toBe('#808080')
  })

  it('puts white text on deep colors and dark text on light ones', () => {
    expect(readableTextColor('#1e40af')).toBe('#ffffff')
    expect(readableTextColor('#dbeafe')).toBe('#111111')
  })

  it('tints the branch from the sidebar so row text keeps its contrast', () => {
    const dark = presetLook('#2563eb', '#2a2a2a')
    expect(readableTextColor(dark.branch)).toBe('#ffffff')
    expect(readableTextColor(dark.header)).toBe('#ffffff')
    const light = presetLook('#2563eb', '#f5f5f5')
    expect(readableTextColor(light.branch)).toBe('#111111')
    expect(readableTextColor(light.header)).toBe('#ffffff')
  })
})

describe('parseHostSectionAppearance', () => {
  it('falls back on missing or broken storage', () => {
    expect(parseHostSectionAppearance(null)).toEqual({
      headerSize: DEFAULT_HOST_HEADER_SIZE,
      hosts: {}
    })
    expect(parseHostSectionAppearance('{nope').hosts).toEqual({})
  })

  it('keeps valid looks and drops invalid fields', () => {
    const parsed = parseHostSectionAppearance(
      JSON.stringify({
        headerSize: 'x-large',
        hosts: {
          'runtime:a': { header: '#1E40AF', branch: 'red', icon: 'home' },
          'runtime:b': { header: 'nope', icon: 'unknown' },
          'runtime:c': 'junk'
        }
      })
    )
    expect(parsed.headerSize).toBe('x-large')
    expect(parsed.hosts).toEqual({ 'runtime:a': { header: '#1e40af', icon: 'home' } })
  })

  it('ignores an unknown header size', () => {
    expect(parseHostSectionAppearance('{"headerSize":"huge"}').headerSize).toBe(
      DEFAULT_HOST_HEADER_SIZE
    )
  })
})

describe('cleanLook', () => {
  it('treats the default server icon and empty looks as no look', () => {
    expect(cleanLook({ icon: 'server' })).toBeNull()
    expect(cleanLook({})).toBeNull()
    expect(cleanLook(null)).toBeNull()
  })
})
