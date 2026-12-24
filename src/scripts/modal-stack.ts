/**
 * One owner for every modal surface: the mobile table of contents, the
 * glossary sheet and the photo viewer.
 *
 * Consumers render their own markup and call `openModal` / `closeModal`; everything a modal implies for the rest of
 * the page lives here, so no consumer handles Escape, focus or scrolling:
 *
 * - **Escape** in the capture phase closes the top modal (its `onClose` runs,
 *   and the registration is dropped even if the consumer forgets to).
 * - **Tab** is trapped in the top modal, and focus that escaped is pulled back
 *   on Tab and on `focusin`.
 * - **Isolation**: every sibling at every ancestor level of the active layer
 *   (`[data-modal-layer]`, or the dialog itself) is `inert`; earlier `inert`
 *   values are restored afterwards; a MutationObserver re-applies it.
 * - **Scroll lock** on `html` and `body`, compensating the scrollbar width,
 *   with the position restored instantly on release.
 * - **Layering**: each stacked layer gets `max(its z-index or 400, previous + 2)`.
 * - **Focus return** to the trigger when it is still connected, visible, not
 *   inert and inside the new top modal; otherwise into the new top modal, or
 *   to `#main-content`.
 *
 * Everything else that must react — the sticky audio player, the floating and
 * mobile action buttons, the background art, the global shortcuts — listens
 * for `modal:change` on `document` or asks `isAnyModalOpen()`.
 *
 * Leaving the page (`pagehide`) releases everything without moving focus or
 * scroll, so a page restored from the back/forward cache comes back with
 * nothing open and nothing locked.
 */

export interface ModalOptions {
  /** The dialog element. May be set later with `setModalElement`. */
  element?: HTMLElement | null
  /** Where focus returns. Defaults to whatever had focus when it opened. */
  trigger?: HTMLElement | null
  /** Called when the stack closes the modal (Escape, leaving the page). */
  onClose?: () => void
}

export interface ModalChangeDetail {
  open: boolean
  /** The top modal's id, or null once the last one closed. */
  top: string | null
}

declare global {
  interface DocumentEventMap {
    'modal:change': CustomEvent<ModalChangeDetail>
  }
}

interface ModalRegistration {
  id: string
  onClose?: () => void
  returnFocusEl: HTMLElement | null
  element?: HTMLElement | null
  layer?: HTMLElement
  originalZIndex?: string
}

const activeModals: string[] = []
const registrations = new Map<string, ModalRegistration>()
const inertElements = new Map<HTMLElement, boolean>()
let unlockDocument: ((restoreScroll: boolean) => void) | undefined
let observer: MutationObserver | undefined
let wasOpen = false

export function isAnyModalOpen() {
  return activeModals.length > 0
}

export function topModalId() {
  return activeModals.at(-1) ?? null
}

export function isModalOpen(id: string) {
  return activeModals.includes(id)
}

function topModal() {
  return registrations.get(topModalId() ?? '')
}

function focusInside(modal = topModal()) {
  const element = modal?.element
  if (element?.isConnected && !element.contains(document.activeElement))
    element.focus({ preventScroll: true })
}

function focusableElements(element: HTMLElement) {
  return [
    ...element.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  ].filter((el) => el.tabIndex >= 0 && el.getClientRects().length > 0 && !el.closest('[inert]'))
}

function onKeydown(event: KeyboardEvent) {
  const modal = topModal()
  if (!modal) return
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopImmediatePropagation()
    // Close the registration even if a consumer forgets to.
    modal.onClose?.()
    closeModal(modal.id)
  } else if (event.key === 'Tab' && modal.element) {
    const elements = focusableElements(modal.element)
    const first = elements[0]
    const last = elements.at(-1)
    const active = document.activeElement as HTMLElement | null
    const inside = !!active && elements.includes(active)
    if (!first) {
      event.preventDefault()
      modal.element.focus({ preventScroll: true })
    } else if (event.shiftKey && (active === first || !inside)) {
      event.preventDefault()
      last?.focus({ preventScroll: true })
    } else if (!event.shiftKey && (active === last || !inside)) {
      event.preventDefault()
      first.focus({ preventScroll: true })
    }
  }
}

function onFocusin() {
  focusInside()
}

function restoreInert() {
  for (const [element, previous] of inertElements) element.inert = previous
  inertElements.clear()
}

function updateIsolation() {
  const element = topModal()?.element
  if (!element?.isConnected) return
  restoreInert()
  // Isolate siblings at every ancestor, including the header and lower
  // modal layers. The active layer includes its clickable backdrop.
  let branch = element.closest<HTMLElement>('[data-modal-layer]') ?? element
  while (branch !== document.body && branch.parentElement) {
    for (const sibling of branch.parentElement.children) {
      if (sibling !== branch && sibling instanceof HTMLElement) {
        inertElements.set(sibling, sibling.inert)
        sibling.inert = true
      }
    }
    branch = branch.parentElement
  }
}

function updateLayers() {
  let previousZIndex = 0
  for (const id of activeModals) {
    const modal = registrations.get(id)
    if (!modal?.layer) continue
    modal.layer.style.zIndex = modal.originalZIndex ?? ''
    const base = Number.parseInt(getComputedStyle(modal.layer).zIndex) || 400
    previousZIndex = Math.max(base, previousZIndex + 2)
    modal.layer.style.zIndex = String(previousZIndex)
  }
}

/**
 * `html[data-modal-open]` lets CSS hide what must not show behind a modal;
 * `modal:change` fires whenever "is any modal open" flips (the art engines,
 * the audio player and the action buttons subscribe to it).
 */
function announce() {
  const open = isAnyModalOpen()
  if (open === wasOpen) return
  wasOpen = open
  if (open) document.documentElement.dataset.modalOpen = ''
  else delete document.documentElement.dataset.modalOpen
  document.dispatchEvent(
    new CustomEvent<ModalChangeDetail>('modal:change', { detail: { open, top: topModalId() } }),
  )
}

function syncDocument(restoreScroll = true) {
  if (isAnyModalOpen() && !unlockDocument) {
    const html = document.documentElement
    const body = document.body
    const scrollX = window.scrollX
    const scrollY = window.scrollY
    const previous = {
      htmlOverflow: html.style.overflow,
      bodyOverflow: body.style.overflow,
      paddingRight: body.style.paddingRight,
    }
    const scrollbarWidth = window.innerWidth - html.clientWidth
    if (scrollbarWidth > 0)
      body.style.paddingRight = `${Number.parseFloat(getComputedStyle(body).paddingRight) + scrollbarWidth}px`
    html.style.overflow = 'hidden'
    body.style.overflow = 'hidden'
    document.addEventListener('keydown', onKeydown, true)
    document.addEventListener('focusin', onFocusin, true)
    observer = new MutationObserver(updateIsolation)
    observer.observe(body, { childList: true, subtree: true })
    unlockDocument = (restore) => {
      observer?.disconnect()
      observer = undefined
      document.removeEventListener('keydown', onKeydown, true)
      document.removeEventListener('focusin', onFocusin, true)
      restoreInert()
      html.style.overflow = previous.htmlOverflow
      body.style.overflow = previous.bodyOverflow
      body.style.paddingRight = previous.paddingRight
      if (restore) window.scrollTo({ left: scrollX, top: scrollY, behavior: 'instant' })
    }
  }
  if (!isAnyModalOpen()) {
    unlockDocument?.(restoreScroll)
    unlockDocument = undefined
  } else {
    updateLayers()
    updateIsolation()
  }
  announce()
}

export function openModal(id: string, options: ModalOptions = {}) {
  if (isModalOpen(id)) return
  registrations.set(id, {
    id,
    onClose: options.onClose,
    returnFocusEl: options.trigger ?? (document.activeElement as HTMLElement | null),
  })
  activeModals.push(id)
  if (options.element) setModalElement(id, options.element)
  else syncDocument()
}

export function setModalElement(id: string, element: HTMLElement | null) {
  const modal = registrations.get(id)
  if (!modal) return
  modal.element = element
  const layer = element?.closest<HTMLElement>('[data-modal-layer]') ?? element
  if (layer && modal.layer !== layer) {
    modal.layer = layer
    modal.originalZIndex = layer.style.zIndex
  }
  syncDocument()
  if (id === topModalId()) focusInside(modal)
}

export function closeModal(id: string) {
  const index = activeModals.indexOf(id)
  if (index === -1) return
  const wasTop = id === topModalId()
  const modal = registrations.get(id)
  activeModals.splice(index, 1)
  registrations.delete(id)
  if (modal?.layer) modal.layer.style.zIndex = modal.originalZIndex ?? ''
  syncDocument()
  if (!wasTop) return
  // One microtask later: the consumer has hidden its
  // dialog by then, so the visibility checks below see the final state.
  queueMicrotask(() => {
    const trigger = modal?.returnFocusEl
    const top = topModal()
    if (
      trigger?.isConnected &&
      trigger.getClientRects().length > 0 &&
      !trigger.closest('[inert]') &&
      (!top || top.element?.contains(trigger))
    )
      trigger.focus({ preventScroll: true })
    else if (top) focusInside(top)
    else document.getElementById('main-content')?.focus({ preventScroll: true })
  })
}

/**
 * The open/close fade of a `.modal-layer.modal-fade` element (main.css): shown with `data-modal-state="closed"`, flipped to
 * `open` on the next frame so the 180 ms opacity fade runs, and on close
 * faded back and `hidden` once the fade ends. A closing layer is `inert`, so
 * the backdrop cannot be clicked again while it fades.
 */
const fadeTimers = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>()

export function showModalLayer(layer: HTMLElement) {
  clearTimeout(fadeTimers.get(layer))
  layer.inert = false
  if (layer.hidden) {
    layer.dataset.modalState = 'closed'
    layer.hidden = false
    // Commit the closed state before flipping it, or nothing transitions.
    void layer.offsetWidth
  }
  layer.dataset.modalState = 'open'
}

export function hideModalLayer(layer: HTMLElement, immediate = false) {
  if (layer.hidden) return
  layer.dataset.modalState = 'closed'
  layer.inert = true
  clearTimeout(fadeTimers.get(layer))
  const duration = Number.parseFloat(getComputedStyle(layer).transitionDuration) || 0
  const finish = () => {
    if (layer.dataset.modalState === 'closed') layer.hidden = true
  }
  if (immediate || duration === 0) finish()
  else fadeTimers.set(layer, setTimeout(finish, duration * 1000 + 20))
}

/**
 * Leaving the page: close every modal without returning focus or restoring
 * the scroll position, and without the fade — a page restored from the
 * back/forward cache must not show sheets fading out.
 */
function releaseAllModals() {
  if (!activeModals.length) return
  const closing = [...activeModals].reverse().map((id) => registrations.get(id))
  activeModals.length = 0
  registrations.clear()
  for (const modal of closing) {
    if (modal?.layer) modal.layer.style.zIndex = modal.originalZIndex ?? ''
    try {
      modal?.onClose?.()
    } catch (error) {
      console.error(error)
    }
    if (modal?.layer?.dataset.modalState) hideModalLayer(modal.layer, true)
  }
  syncDocument(false)
}

// Registered here rather than by a consumer: this module is loaded whenever
// anything can open a modal, so nothing can leak a lock into the
// back/forward cache.
window.addEventListener('pagehide', releaseAllModals)
