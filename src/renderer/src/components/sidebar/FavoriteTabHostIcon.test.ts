import { describe, expect, it } from 'vitest'
import { parseFavoriteHostIconPosition } from './FavoriteTabHostIcon'

describe('parseFavoriteHostIconPosition', () => {
  it('reads a stored position', () => {
    expect(parseFavoriteHostIconPosition('after-icon', null)).toBe('after-icon')
    expect(parseFavoriteHostIconPosition('start', '0')).toBe('start')
  })

  it('carries the old on/off switch over, on meaning the far right', () => {
    expect(parseFavoriteHostIconPosition(null, '1')).toBe('end')
    expect(parseFavoriteHostIconPosition(null, '0')).toBe('off')
    expect(parseFavoriteHostIconPosition(null, null)).toBe('off')
  })

  it('ignores an unknown value', () => {
    expect(parseFavoriteHostIconPosition('middle', null)).toBe('off')
  })
})
