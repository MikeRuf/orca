import { describe, expect, it } from 'vitest'
import type { RenderRow } from '../listing/render-row'
import { setHostHeaderSize } from '../host-appearance/host-section-appearance-store'
import { estimateRenderRowSize, getHostHeaderRowHeight } from './virtual-rows'

describe('host header row height', () => {
  it('follows the header size setting, so a larger card never overlaps the next row', () => {
    // Card h-8 / h-10 / h-12 plus the header's pt-1.
    setHostHeaderSize('compact')
    expect(getHostHeaderRowHeight()).toBe(36)
    setHostHeaderSize('large')
    expect(getHostHeaderRowHeight()).toBe(44)
    setHostHeaderSize('x-large')
    expect(getHostHeaderRowHeight()).toBe(52)
  })

  it('sizes host header slots from it', () => {
    const rows = [{ type: 'host-header' }] as unknown as RenderRow[]
    setHostHeaderSize('x-large')
    expect(estimateRenderRowSize(rows, 0, 0, null)).toBe(52 + 6)
    setHostHeaderSize('compact')
    expect(estimateRenderRowSize(rows, 0, 0, null)).toBe(36 + 6)
  })
})
