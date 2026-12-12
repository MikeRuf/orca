import { useSyncExternalStore } from 'react'

/** How the sidebar's Recent tabs list is cut down: rows shown, and the optional Show more button. */
export type RecentTabsConfig = {
  /** Rows shown before any Show more click. */
  shown: number
  /** Whether a Show more button appears when the history holds more than `shown`. */
  showMore: boolean
  /** Rows each Show more click adds. */
  step: number
}

/** The history kept behind the list; the most any setting can reveal. */
export const RECENT_TABS_HISTORY_LIMIT = 100

// Today's list: twelve rows and no button, so an unconfigured desktop sees no change.
export const DEFAULT_RECENT_TABS_CONFIG: RecentTabsConfig = { shown: 12, showMore: false, step: 12 }

// Per desktop, like the list itself (tab-shortcuts-store): a display habit, not project data.
const STORAGE_KEY = 'orca.recentTabs.config.v1'

function clampCount(value: unknown, fallback: number): number {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value
  if (typeof n !== 'number' || !Number.isFinite(n)) {
    return fallback
  }
  return Math.min(RECENT_TABS_HISTORY_LIMIT, Math.max(1, Math.round(n)))
}

/** Any stored or typed value to a usable config; bad fields fall back to their defaults one by one. */
export function normalizeRecentTabsConfig(raw: unknown): RecentTabsConfig {
  const value = (raw && typeof raw === 'object' ? raw : {}) as Partial<
    Record<keyof RecentTabsConfig, unknown>
  >
  return {
    shown: clampCount(value.shown, DEFAULT_RECENT_TABS_CONFIG.shown),
    showMore:
      typeof value.showMore === 'boolean' ? value.showMore : DEFAULT_RECENT_TABS_CONFIG.showMore,
    step: clampCount(value.step, DEFAULT_RECENT_TABS_CONFIG.step)
  }
}

export function parseRecentTabsConfig(stored: string | null): RecentTabsConfig {
  if (!stored) {
    return DEFAULT_RECENT_TABS_CONFIG
  }
  try {
    return normalizeRecentTabsConfig(JSON.parse(stored))
  } catch {
    return DEFAULT_RECENT_TABS_CONFIG
  }
}

/**
 * Rows visible after `clicks` Show more clicks, and whether the button still has anything to add.
 * Without the button the list stops at `shown`, as it always did.
 */
export function visibleRecentTabCount(
  config: RecentTabsConfig,
  available: number,
  clicks: number
): { visible: number; more: boolean } {
  const target = config.showMore ? config.shown + config.step * Math.max(0, clicks) : config.shown
  const visible = Math.min(available, target)
  return { visible, more: config.showMore && visible < available }
}

const listeners = new Set<() => void>()
// useSyncExternalStore needs a stable snapshot: re-parse only when the stored text changes.
let cachedRaw: string | null | undefined
let cached: RecentTabsConfig = DEFAULT_RECENT_TABS_CONFIG

function read(): RecentTabsConfig {
  let raw: string | null = null
  try {
    raw = window.localStorage.getItem(STORAGE_KEY)
  } catch {
    // Blocked storage: defaults.
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw
    cached = parseRecentTabsConfig(raw)
  }
  return cached
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The saved config outside React (the Alt+R switcher reads it on each press). */
export function readRecentTabsConfig(): RecentTabsConfig {
  return read()
}

export function useRecentTabsConfig(): RecentTabsConfig {
  return useSyncExternalStore(subscribe, read, read)
}

/** Saves a patch; null puts every field back to its default. */
export function setRecentTabsConfig(patch: Partial<RecentTabsConfig> | null): void {
  try {
    if (patch === null) {
      window.localStorage.removeItem(STORAGE_KEY)
    } else {
      const next = normalizeRecentTabsConfig({ ...read(), ...patch })
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    }
  } catch {
    // Blocked storage: nothing to remember it in.
  }
  listeners.forEach((listener) => listener())
}
