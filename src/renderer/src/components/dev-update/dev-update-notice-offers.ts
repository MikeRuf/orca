import {
  pendingDevUpdateOfferKey,
  type PendingDevUpdate
} from '../../../../shared/pending-dev-update'

// sessionStorage: a dismissal survives a window reload and ends with the app run.
const DISMISSED_OFFER_KEY = 'orca.pendingDevUpdate.dismissedOffer'
export const LEGACY_DISMISSED_COMMIT_KEY = 'orca.pendingDevUpdate.dismissedCommit'

type DismissalStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export type NoticeToasts = {
  show: (id: string, pending: PendingDevUpdate, onDismiss: () => void) => void
  dismiss: (id: string) => void
}

/**
 * Decides when the notice shows. A dismissal holds only while that same build (commit and
 * builtAt) stays on offer: a withdrawn note, a rebuild or a newer build all bring the notice back.
 *
 * Each appearance gets its own toast id. sonner applies toast.dismiss on the next animation
 * frame and then calls onDismiss as it does for the close button; a hidden window has no frames,
 * so with one shared id the 05:00 rebuild's withdrawal (2026-12-13) landed after the same commit
 * was back on offer, removed the new toast and was saved as Mike closing it.
 */
export function createPendingDevUpdateNotice(
  toasts: NoticeToasts,
  store: DismissalStore,
  idPrefix: string
): { offer: (pending: PendingDevUpdate | null) => void } {
  let shown: { id: string; key: string } | null = null
  let sequence = 0
  return {
    offer(pending) {
      const key = pending ? pendingDevUpdateOfferKey(pending) : null
      if (shown && shown.key !== key) {
        const { id } = shown
        shown = null
        toasts.dismiss(id)
      }
      if (!pending || !key) {
        store.removeItem(DISMISSED_OFFER_KEY)
        return
      }
      if (shown) {
        return
      }
      if (store.getItem(DISMISSED_OFFER_KEY) === key) {
        return
      }
      store.removeItem(DISMISSED_OFFER_KEY)
      const id = `${idPrefix}:${++sequence}`
      shown = { id, key }
      toasts.show(id, pending, () => {
        // Only the toast still on screen can have been closed by the person.
        if (shown?.id === id) {
          store.setItem(DISMISSED_OFFER_KEY, key)
        }
      })
    }
  }
}
