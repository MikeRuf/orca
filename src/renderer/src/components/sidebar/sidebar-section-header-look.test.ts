import { describe, expect, it } from 'vitest'
import {
  HEADER_FONT_SIZE_MAX,
  HEADER_FONT_SIZE_MIN,
  normalizeSidebarSectionHeaderLook,
  parseSidebarSectionHeaderLooks,
  sidebarSectionHeaderStyles
} from './sidebar-section-header-look'

describe('parseSidebarSectionHeaderLooks', () => {
  it('reads each known header and drops unknown ones', () => {
    const stored = JSON.stringify({
      recents: { fontSize: 14, color: '#FF0000', background: '#123' },
      projects: { color: '#00ff00' },
      bots: { color: '#ffffff' }
    })
    expect(parseSidebarSectionHeaderLooks(stored)).toEqual({
      recents: { fontSize: 14, color: '#ff0000', background: '#112233' },
      projects: { color: '#00ff00' }
    })
  })

  it('returns nothing for missing or broken storage', () => {
    expect(parseSidebarSectionHeaderLooks(null)).toEqual({})
    expect(parseSidebarSectionHeaderLooks('{')).toEqual({})
    expect(parseSidebarSectionHeaderLooks('"x"')).toEqual({})
  })

  it('omits a header whose every field is invalid', () => {
    expect(parseSidebarSectionHeaderLooks('{"favorites":{"color":"red"}}')).toEqual({})
  })
})

describe('normalizeSidebarSectionHeaderLook', () => {
  it('keeps values that reach inline CSS safe', () => {
    expect(
      normalizeSidebarSectionHeaderLook({ color: 'red; background: url(x)', background: 12 })
    ).toEqual({})
  })

  it('clamps and rounds the font size', () => {
    expect(normalizeSidebarSectionHeaderLook({ fontSize: 2 })).toEqual({
      fontSize: HEADER_FONT_SIZE_MIN
    })
    expect(normalizeSidebarSectionHeaderLook({ fontSize: 99 })).toEqual({
      fontSize: HEADER_FONT_SIZE_MAX
    })
    expect(normalizeSidebarSectionHeaderLook({ fontSize: '13.4' })).toEqual({ fontSize: 13 })
    expect(normalizeSidebarSectionHeaderLook({ fontSize: Number.NaN })).toEqual({})
  })
})

describe('sidebarSectionHeaderStyles', () => {
  it('leaves the built-in look alone when nothing is set', () => {
    expect(sidebarSectionHeaderStyles(undefined)).toEqual({ row: {}, title: {} })
  })

  it('maps a look to row and title styles', () => {
    expect(
      sidebarSectionHeaderStyles({ fontSize: 14, color: '#ff0000', background: '#000000' })
    ).toEqual({
      row: { backgroundColor: '#000000' },
      title: { fontSize: '14px', color: '#ff0000' }
    })
  })
})
