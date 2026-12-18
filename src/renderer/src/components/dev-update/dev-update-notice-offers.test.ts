import { describe, expect, it } from 'vitest'
import type { PendingDevUpdate } from '../../../../shared/pending-dev-update'
import { createPendingDevUpdateNotice } from './dev-update-notice-offers'

const build: PendingDevUpdate = {
  commit: 'cf7e9751afdb1165384ddcf56b7dda66ef1cc61e',
  version: '1.4.308',
  installer: 'C:\\orca-windows-setup.exe',
  builtAt: '2026-12-13T00:21:10'
}
const rebuild = { ...build, builtAt: '2026-12-13T05:07:55' }
const newer = { ...build, commit: '0ac67a2e8af58483e6d47ebd1b40605b1abf0668' }

function memoryStore(): Storage {
  const values = new Map<string, string>()
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key)
  } as Storage
}

/**
 * sonner as the notice meets it: toast.dismiss takes effect on a later animation frame and then
 * calls onDismiss, and a toast() with an id already on screen replaces that toast in place.
 */
function fakeSonner() {
  const visible = new Map<string, () => void>()
  const queuedDismissals: string[] = []
  return {
    toasts: {
      show: (id: string, _pending: PendingDevUpdate, onDismiss: () => void) => {
        visible.set(id, onDismiss)
      },
      dismiss: (id: string) => void queuedDismissals.push(id)
    },
    visibleCount: () => visible.size,
    runAnimationFrame: () => {
      for (const id of queuedDismissals.splice(0)) {
        const onDismiss = visible.get(id)
        visible.delete(id)
        onDismiss?.()
      }
    },
    clickClose: () => {
      const [id, onDismiss] = [...visible.entries()][0]
      visible.delete(id)
      onDismiss()
    }
  }
}

function start(store = memoryStore()) {
  const sonner = fakeSonner()
  const notice = createPendingDevUpdateNotice(sonner.toasts, store, 'notice')
  return { sonner, notice, store }
}

describe('pending dev update notice', () => {
  it('stays closed while the same build stays on offer', () => {
    const { sonner, notice } = start()
    notice.offer(build)
    sonner.clickClose()
    notice.offer({ ...build })
    sonner.runAnimationFrame()
    expect(sonner.visibleCount()).toBe(0)
  })

  it('keeps a dismissal across a window reload and drops it on an app restart', () => {
    const first = start()
    first.notice.offer(build)
    first.sonner.clickClose()

    const reloaded = start(first.store)
    reloaded.notice.offer(build)
    expect(reloaded.sonner.visibleCount()).toBe(0)

    const restarted = start()
    restarted.notice.offer(build)
    expect(restarted.sonner.visibleCount()).toBe(1)
  })

  it('returns for a rebuild of the same commit and for a newer build', () => {
    for (const next of [rebuild, newer]) {
      const { sonner, notice } = start()
      notice.offer(build)
      sonner.clickClose()
      notice.offer(next)
      sonner.runAnimationFrame()
      expect(sonner.visibleCount()).toBe(1)
    }
  })

  it('returns after the note was withdrawn and written again', () => {
    const { sonner, notice } = start()
    notice.offer(build)
    sonner.clickClose()
    notice.offer(null)
    notice.offer(build)
    sonner.runAnimationFrame()
    expect(sonner.visibleCount()).toBe(1)
  })

  it('does not take a withdrawal applied late, in a hidden window, for the person closing it', () => {
    const { sonner, notice, store } = start()
    notice.offer(build)
    // The 05:00 rebuild: note withdrawn and rewritten with no animation frame in between.
    notice.offer(null)
    notice.offer(rebuild)
    sonner.runAnimationFrame()
    expect(sonner.visibleCount()).toBe(1)

    const reloaded = start(store)
    reloaded.notice.offer(rebuild)
    expect(reloaded.sonner.visibleCount()).toBe(1)
  })
})
