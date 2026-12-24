import { useSyncExternalStore } from 'react'
import type React from 'react'
import { normalizeHexColor } from './worktree-list/host-appearance/host-section-appearance'

/** The top-level sidebar headers whose look can be configured. */
export type SidebarSectionHeaderId = 'favorites' | 'recents' | 'projects'
export const SIDEBAR_SECTION_HEADER_IDS: readonly SidebarSectionHeaderId[] = [
  'favorites',
  'recents',
  'projects'
]

/** One header's look; an absent field keeps that header's built-in style. */
export type SidebarSectionHeaderLook = {
  /** Title size in px. */
  fontSize?: number
  /** Title color, #rrggbb. */
  color?: string
  /** Header row background, #rrggbb. */
  background?: string
}

export const HEADER_FONT_SIZE_MIN = 9
export const HEADER_FONT_SIZE_MAX = 24

// Per desktop, like the host header looks (host-section-appearance): one client's display taste.
const STORAGE_KEY = 'orca.sidebarSectionHeaders.v1'

/** A stored or typed look made safe for inline CSS: hand-edited storage can hold anything. */
export function normalizeSidebarSectionHeaderLook(raw: unknown): SidebarSectionHeaderLook {
  if (!raw || typeof raw !== 'object') {
    return {}
  }
  const value = raw as Record<string, unknown>
  const look: SidebarSectionHeaderLook = {}
  const size = typeof value.fontSize === 'string' ? Number(value.fontSize) : value.fontSize
  if (typeof size === 'number' && Number.isFinite(size)) {
    look.fontSize = Math.min(HEADER_FONT_SIZE_MAX, Math.max(HEADER_FONT_SIZE_MIN, Math.round(size)))
  }
  const color = normalizeHexColor(value.color)
  if (color) {
    look.color = color
  }
  const background = normalizeHexColor(value.background)
  if (background) {
    look.background = background
  }
  return look
}

export type SidebarSectionHeaderLooks = Partial<
  Record<SidebarSectionHeaderId, SidebarSectionHeaderLook>
>

export function parseSidebarSectionHeaderLooks(stored: string | null): SidebarSectionHeaderLooks {
  let raw: unknown
  try {
    raw = stored ? JSON.parse(stored) : null
  } catch {
    return {}
  }
  if (!raw || typeof raw !== 'object') {
    return {}
  }
  const looks: SidebarSectionHeaderLooks = {}
  for (const id of SIDEBAR_SECTION_HEADER_IDS) {
    const look = normalizeSidebarSectionHeaderLook((raw as Record<string, unknown>)[id])
    if (Object.keys(look).length > 0) {
      looks[id] = look
    }
  }
  return looks
}

/** Inline styles for the header row and its title; empty objects leave the built-in classes alone. */
export function sidebarSectionHeaderStyles(look: SidebarSectionHeaderLook | undefined): {
  row: React.CSSProperties
  title: React.CSSProperties
} {
  return {
    row: look?.background ? { backgroundColor: look.background } : {},
    title: {
      ...(look?.fontSize ? { fontSize: `${look.fontSize}px` } : {}),
      ...(look?.color ? { color: look.color } : {})
    }
  }
}

const listeners = new Set<() => void>()
// useSyncExternalStore needs a stable snapshot: re-parse only when the stored text changes.
let cachedRaw: string | null | undefined
let cached: SidebarSectionHeaderLooks = {}

function read(): SidebarSectionHeaderLooks {
  let raw: string | null = null
  try {
    raw = window.localStorage.getItem(STORAGE_KEY)
  } catch {
    // Blocked storage: built-in looks.
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw
    cached = parseSidebarSectionHeaderLooks(raw)
  }
  return cached
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useSidebarSectionHeaderLook(
  id: SidebarSectionHeaderId
): SidebarSectionHeaderLook | undefined {
  return useSyncExternalStore(subscribe, read, read)[id]
}

/** Replaces one header's look; null or an empty look restores the built-in style. */
export function setSidebarSectionHeaderLook(
  id: SidebarSectionHeaderId,
  look: SidebarSectionHeaderLook | null
): void {
  const next = { ...read() }
  const safe = normalizeSidebarSectionHeaderLook(look)
  if (Object.keys(safe).length > 0) {
    next[id] = safe
  } else {
    delete next[id]
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Blocked storage: nothing to remember it in.
  }
  listeners.forEach((listener) => listener())
}
