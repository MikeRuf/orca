// Marks an agent draws on Orca's window, the way chrome_agent marks a web page: a ring around the
// element and a short note beside it. Plain DOM in one fixed layer, outside React, so a mark works on
// any element without each component opting in, and follows the element through scrolls and resizes.

export type UiMarkOptions = {
  note?: string
  /** Dim the rest of the window until Mike clicks the marked element. */
  untilClick?: boolean
  /** Fade the mark after this many seconds; otherwise it stays until replaced, cleared or clicked. */
  forSeconds?: number
}

type Mark = {
  find: () => HTMLElement | null
  element: HTMLElement | null
  ring: HTMLDivElement
  bubble: HTMLDivElement | null
  untilClick: boolean
  timer: number | null
}

const LAYER_ID = 'orca-ui-automation-marks'
const STYLE_ID = 'orca-ui-automation-marks-style'
const RING_COLOR = '#f5a524'
const MAX_NOTE = 300
const marks = new Set<Mark>()
let frame: number | null = null
let pointerListenerInstalled = false

function installStyle(): void {
  if (document.getElementById(STYLE_ID)) {
    return
  }
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = `
@keyframes orca-ui-mark-pulse { 0%, 100% { outline-offset: 2px; } 50% { outline-offset: 6px; } }
#${LAYER_ID} { position: fixed; inset: 0; pointer-events: none; z-index: 2147483000; }
#${LAYER_ID} .orca-ui-mark-ring { position: fixed; border-radius: 6px; border: 3px solid ${RING_COLOR};
  outline: 2px solid ${RING_COLOR}66; animation: orca-ui-mark-pulse 1.6s ease-in-out infinite;
  transition: opacity 400ms ease; box-sizing: border-box; }
#${LAYER_ID} .orca-ui-mark-ring[data-dim='true'] { box-shadow: 0 0 0 100vmax rgba(0, 0, 0, 0.45); }
#${LAYER_ID} .orca-ui-mark-note { position: fixed; max-width: 320px; pointer-events: auto;
  background: #1f1f23; color: #f4f4f5; border: 1px solid ${RING_COLOR}; border-radius: 6px;
  padding: 6px 28px 6px 10px; font: 12px/1.4 system-ui, sans-serif; box-shadow: 0 4px 14px rgba(0,0,0,.35);
  transition: opacity 400ms ease; white-space: pre-wrap; overflow-wrap: anywhere; }
#${LAYER_ID} .orca-ui-mark-close { position: absolute; top: 2px; right: 4px; border: 0; background: none;
  color: inherit; font-size: 14px; line-height: 1; cursor: pointer; padding: 2px 4px; opacity: .75; }
#${LAYER_ID} .orca-ui-mark-close:hover { opacity: 1; }
`
  document.head.appendChild(style)
}

function layer(): HTMLDivElement {
  let element = document.getElementById(LAYER_ID) as HTMLDivElement | null
  if (!element) {
    installStyle()
    element = document.createElement('div')
    element.id = LAYER_ID
    element.setAttribute('aria-hidden', 'true')
    document.body.appendChild(element)
  }
  return element
}

function removeMark(mark: Mark): void {
  if (mark.timer !== null) {
    window.clearTimeout(mark.timer)
  }
  mark.ring.remove()
  mark.bubble?.remove()
  marks.delete(mark)
  if (marks.size === 0) {
    document.getElementById(LAYER_ID)?.remove()
  }
}

function fadeMark(mark: Mark): void {
  mark.ring.style.opacity = '0'
  if (mark.bubble) {
    mark.bubble.style.opacity = '0'
  }
  window.setTimeout(() => removeMark(mark), 450)
}

function placeBubble(bubble: HTMLDivElement, rect: DOMRect): void {
  const gap = 8
  const width = bubble.offsetWidth
  const height = bubble.offsetHeight
  const below = rect.bottom + gap + height <= window.innerHeight
  const top = below ? rect.bottom + gap : Math.max(4, rect.top - gap - height)
  const left = Math.min(Math.max(4, rect.left), Math.max(4, window.innerWidth - width - 4))
  bubble.style.top = `${top}px`
  bubble.style.left = `${left}px`
}

// React may replace the marked node on a re-render; the finder picks up its successor.
function currentElement(mark: Mark): HTMLElement | null {
  if (!mark.element?.isConnected) {
    mark.element = mark.find()
  }
  return mark.element
}

function update(): void {
  frame = null
  for (const mark of marks) {
    const element = currentElement(mark)
    const rect = element?.getBoundingClientRect()
    const shown = rect !== undefined && rect.width > 0 && rect.height > 0
    mark.ring.style.display = shown ? '' : 'none'
    if (mark.bubble) {
      mark.bubble.style.display = shown ? '' : 'none'
    }
    if (!shown || !rect) {
      continue
    }
    mark.ring.style.top = `${rect.top - 4}px`
    mark.ring.style.left = `${rect.left - 4}px`
    mark.ring.style.width = `${rect.width + 8}px`
    mark.ring.style.height = `${rect.height + 8}px`
    if (mark.bubble) {
      placeBubble(mark.bubble, rect)
    }
  }
  if (marks.size > 0) {
    frame = window.requestAnimationFrame(update)
  }
}

function inside(rect: DOMRect, x: number, y: number): boolean {
  return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom
}

// A click on a marked element is the answer the mark asked for, so the mark lifts and the click
// still reaches the element (the layer takes no pointer events).
function installPointerListener(): void {
  if (pointerListenerInstalled) {
    return
  }
  pointerListenerInstalled = true
  window.addEventListener(
    'pointerdown',
    (event) => {
      for (const mark of [...marks]) {
        const rect = mark.element?.getBoundingClientRect()
        if (rect && inside(rect, event.clientX, event.clientY)) {
          removeMark(mark)
        }
      }
    },
    { capture: true }
  )
}

export function clearUiMarks(): number {
  const count = marks.size
  for (const mark of [...marks]) {
    removeMark(mark)
  }
  return count
}

export function markUiElement(find: () => HTMLElement | null, options: UiMarkOptions): boolean {
  const element = find()
  if (!element) {
    return false
  }
  installPointerListener()
  const root = layer()
  const ring = document.createElement('div')
  ring.className = 'orca-ui-mark-ring'
  ring.dataset.dim = options.untilClick ? 'true' : 'false'
  root.appendChild(ring)
  let bubble: HTMLDivElement | null = null
  const note = options.note?.trim().slice(0, MAX_NOTE)
  const mark: Mark = {
    find,
    element,
    ring,
    bubble: null,
    untilClick: options.untilClick === true,
    timer: null
  }
  if (note) {
    bubble = document.createElement('div')
    bubble.className = 'orca-ui-mark-note'
    bubble.textContent = note
    const close = document.createElement('button')
    close.type = 'button'
    close.className = 'orca-ui-mark-close'
    close.textContent = '×'
    close.setAttribute('aria-label', 'Dismiss')
    close.addEventListener('click', () => removeMark(mark))
    bubble.appendChild(close)
    root.appendChild(bubble)
    mark.bubble = bubble
  }
  if (options.forSeconds && options.forSeconds > 0) {
    mark.timer = window.setTimeout(() => fadeMark(mark), options.forSeconds * 1000)
  }
  marks.add(mark)
  element.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  if (frame === null) {
    frame = window.requestAnimationFrame(update)
  }
  return true
}

export function countUiMarks(): number {
  return marks.size
}
