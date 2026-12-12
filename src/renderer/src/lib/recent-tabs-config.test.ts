import { describe, expect, it } from 'vitest'
import {
  DEFAULT_RECENT_TABS_CONFIG,
  RECENT_TABS_HISTORY_LIMIT,
  normalizeRecentTabsConfig,
  parseRecentTabsConfig,
  visibleRecentTabCount
} from './recent-tabs-config'

describe('parseRecentTabsConfig', () => {
  it('defaults to the list as it was before the setting: twelve rows, no button', () => {
    expect(parseRecentTabsConfig(null)).toEqual({ shown: 12, showMore: false, step: 12 })
    expect(parseRecentTabsConfig('')).toEqual(DEFAULT_RECENT_TABS_CONFIG)
  })

  it('reads a saved config', () => {
    expect(parseRecentTabsConfig('{"shown":5,"showMore":true,"step":3}')).toEqual({
      shown: 5,
      showMore: true,
      step: 3
    })
  })

  it('falls back field by field on bad or hand-edited values', () => {
    expect(parseRecentTabsConfig('not json')).toEqual(DEFAULT_RECENT_TABS_CONFIG)
    expect(parseRecentTabsConfig('[1,2]')).toEqual(DEFAULT_RECENT_TABS_CONFIG)
    expect(parseRecentTabsConfig('{"shown":"x","showMore":"yes","step":null}')).toEqual(
      DEFAULT_RECENT_TABS_CONFIG
    )
    expect(parseRecentTabsConfig('{"shown":7}')).toEqual({
      ...DEFAULT_RECENT_TABS_CONFIG,
      shown: 7
    })
  })

  it('clamps counts to 1..history limit and rounds fractions', () => {
    expect(normalizeRecentTabsConfig({ shown: 0, step: -4 })).toMatchObject({ shown: 1, step: 1 })
    expect(normalizeRecentTabsConfig({ shown: 1e6, step: 2.6 })).toMatchObject({
      shown: RECENT_TABS_HISTORY_LIMIT,
      step: 3
    })
    expect(normalizeRecentTabsConfig({ shown: '8' })).toMatchObject({ shown: 8 })
    expect(normalizeRecentTabsConfig({ shown: Number.POSITIVE_INFINITY })).toMatchObject({
      shown: 12
    })
  })
})

describe('visibleRecentTabCount', () => {
  const config = { shown: 5, showMore: true, step: 3 }

  it('stops at the shown count without the button, however long the history', () => {
    expect(visibleRecentTabCount({ ...config, showMore: false }, 40, 3)).toEqual({
      visible: 5,
      more: false
    })
  })

  it('adds a step per click and drops the button when nothing is left', () => {
    expect(visibleRecentTabCount(config, 10, 0)).toEqual({ visible: 5, more: true })
    expect(visibleRecentTabCount(config, 10, 1)).toEqual({ visible: 8, more: true })
    expect(visibleRecentTabCount(config, 10, 2)).toEqual({ visible: 10, more: false })
  })

  it('shows no button for a history shorter than the shown count', () => {
    expect(visibleRecentTabCount(config, 3, 0)).toEqual({ visible: 3, more: false })
  })
})
