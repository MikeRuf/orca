import { describe, expect, it } from 'vitest'
import { chooseFavoriteIcon, favoriteIconSlug } from './FavoriteTabIcon'
import type { RepoMarkRepo } from '@/components/repo/RepoMark'

const repo = { id: 'r1', displayName: 'travel' } as RepoMarkRepo

describe('chooseFavoriteIcon', () => {
  it('prefers the favorite own icon file', () => {
    expect(chooseFavoriteIcon('data:image/png;base64,x', repo)).toEqual({
      kind: 'file',
      url: 'data:image/png;base64,x'
    })
  })

  it('falls back to the project mark when the favorite has no icon file', () => {
    expect(chooseFavoriteIcon(null, repo)).toEqual({ kind: 'project', repo })
  })

  it('shows nothing when neither is known', () => {
    expect(chooseFavoriteIcon(null, undefined)).toBeNull()
  })
})

describe('favoriteIconSlug', () => {
  it('lowercases and hyphenates the title', () => {
    expect(favoriteIconSlug('  Vietnam Trip! ')).toBe('vietnam-trip')
  })
})
