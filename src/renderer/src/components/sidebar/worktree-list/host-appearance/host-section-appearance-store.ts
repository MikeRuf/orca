import { useSyncExternalStore } from 'react'
import {
  cleanLook,
  parseHostSectionAppearance,
  type HostHeaderSize,
  type HostSectionAppearance,
  type HostSectionLook
} from './host-section-appearance'

const STORAGE_KEY = 'orca.hostSectionAppearance.v1'

function load(): HostSectionAppearance {
  try {
    return parseHostSectionAppearance(window.localStorage.getItem(STORAGE_KEY))
  } catch {
    return parseHostSectionAppearance(null)
  }
}

let state: HostSectionAppearance | null = null
const listeners = new Set<() => void>()

function current(): HostSectionAppearance {
  state ??= load()
  return state
}

function publish(next: HostSectionAppearance): void {
  state = next
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Storage full or blocked: the look still applies until the window closes.
  }
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  if (listeners.size === 1) {
    window.addEventListener('storage', onStorage)
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) {
      window.removeEventListener('storage', onStorage)
    }
  }
}

// Another Orca window changed it: follow along.
function onStorage(event: StorageEvent): void {
  if (event.key === STORAGE_KEY) {
    state = load()
    listeners.forEach((listener) => listener())
  }
}

export function useHostSectionAppearance(): HostSectionAppearance {
  return useSyncExternalStore(subscribe, current, current)
}

/** The size outside React: the virtual list's row estimates read it. */
export function readHostHeaderSize(): HostHeaderSize {
  return current().headerSize
}

export function setHostHeaderSize(headerSize: HostHeaderSize): void {
  publish({ ...current(), headerSize })
}

/** Replaces one host's look; null (or a look with nothing valid) restores the default. */
export function setHostSectionLook(hostId: string, look: HostSectionLook | null): void {
  const hosts = { ...current().hosts }
  const clean = cleanLook(look)
  if (clean) {
    hosts[hostId] = clean
  } else {
    delete hosts[hostId]
  }
  publish({ ...current(), hosts })
}
