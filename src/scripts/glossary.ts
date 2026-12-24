/**
 * Glossary runtime for `[data-glossary-term]` elements:
 *
 * - desktop (≥1024px): hover shows a fixed margin note mirroring the ToC
 *   column; leaving the term closes it after 300ms; click pins it (pin icon
 *   with tilt/fly-away animations); clicking the pinned term or the pin
 *   unpins with a 150ms delayed close; outside clicks close unpinned notes;
 * - the note is positioned at the term's viewport top, clamped to the
 *   viewport with a ResizeObserver re-clamping on content changes;
 * - mobile (<1024px): a bottom sheet dialog owned by the modal stack
 *   (`modal-stack.ts`), which handles Escape, focus and the scroll lock.
 */

import { onMarkup } from './markup.ts'
import {
  closeModal,
  hideModalLayer,
  isModalOpen,
  openModal,
  showModalLayer,
} from './modal-stack.ts'
import { isDismissKey } from './shortcuts.ts'

interface GlossaryState {
  term: string
  definition: string
  termEl: HTMLElement
  pinned: boolean
}

let active: GlossaryState | null = null
let marginNote: HTMLElement | null = null
let sheet: HTMLElement | null = null
let layer: HTMLElement | null = null
let preferredTop = 16
let hoverTimeout: ReturnType<typeof setTimeout> | null = null
let closeTimeout: ReturnType<typeof setTimeout> | null = null
let leaveFrame: ReturnType<typeof setTimeout> | null = null
let resizeObserver: ResizeObserver | null = null

const isMobile = () => window.innerWidth < 1024

// ---------------------------------------------------------------------------
// Margin note (desktop)
// ---------------------------------------------------------------------------

function ensureMarginNote(): HTMLElement {
  if (marginNote && document.body.contains(marginNote)) return marginNote
  const el = document.createElement('div')
  el.className = 'margin-note'
  el.inert = true
  el.innerHTML = `
    <div class="margin-note-header">
      <div class="margin-note-term"></div>
      <div class="margin-note-pin i-solar:pin-bold pin-icon-hidden" role="button" tabindex="-1" aria-hidden="true" title="Unpin" aria-label="Unpin"></div>
    </div>
    <div class="margin-note-body"></div>
  `
  document.body.appendChild(el)
  const pin = el.querySelector<HTMLElement>('.margin-note-pin')!
  pin.addEventListener('pointerdown', (e) => {
    e.stopPropagation()
    e.preventDefault()
    unpin()
  })
  pin.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.stopPropagation()
      e.preventDefault()
      unpin()
    }
  })
  // Keep the note open while the pointer is over it. Registered once per
  // note element, not once per term.
  el.addEventListener('mouseenter', () => {
    if (leaveFrame) {
      clearTimeout(leaveFrame)
      leaveFrame = null
    }
  })
  el.addEventListener('mouseleave', () => {
    if (active && !active.pinned) handleMouseLeave(active.termEl)
  })
  marginNote = el
  return el
}

function clampMarginNotePosition() {
  if (!marginNote || marginNote.inert) return
  const maxTop = Math.max(16, window.innerHeight - marginNote.offsetHeight - 16)
  marginNote.style.top = `${Math.max(16, Math.min(preferredTop, maxTop))}px`
}

function renderMarginNote(state: GlossaryState, termChanged: boolean) {
  const note = ensureMarginNote()
  note.querySelector('.margin-note-term')!.textContent = state.term
  note.querySelector('.margin-note-body')!.innerHTML = state.definition

  const pin = note.querySelector<HTMLElement>('.margin-note-pin')!
  pin.classList.toggle('pin-icon-hidden', !state.pinned)
  pin.classList.toggle('pin-icon-shown', state.pinned)
  // The pin stays in the DOM while unpinned for the fly-away animation, so it
  // must leave the tab order and the accessibility tree while it is hidden.
  // Unpinning from the keyboard would leave focus on a hidden control; hand
  // it to the term, the one place it can sensibly continue from.
  if (!state.pinned && document.activeElement === pin) state.termEl.focus({ preventScroll: true })
  pin.tabIndex = state.pinned ? 0 : -1
  if (state.pinned) pin.removeAttribute('aria-hidden')
  else pin.setAttribute('aria-hidden', 'true')

  if (termChanged) preferredTop = state.termEl.getBoundingClientRect().top
  note.inert = false
  clampMarginNotePosition()

  resizeObserver?.disconnect()
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = resizeObserver || new ResizeObserver(() => clampMarginNotePosition())
    resizeObserver.observe(note)
  }
}

function hideMarginNote() {
  if (marginNote) marginNote.inert = true
  resizeObserver?.disconnect()
}

// ---------------------------------------------------------------------------
// Bottom sheet (mobile)
// ---------------------------------------------------------------------------

const SHEET_ID = 'glossary-sheet'

/**
 * A `.modal-layer` holding the backdrop and the dialog. Escape, focus containment and return, page isolation and the scroll
 * lock all belong to the modal stack; this module only fills it in and
 * shows or hides it.
 */
function ensureSheet() {
  if (sheet && layer && document.body.contains(layer)) return { sheet, layer }
  const closeLabel =
    document.querySelector<HTMLElement>('[data-glossary-close-label]')?.dataset
      .glossaryCloseLabel || 'Close'
  layer = document.createElement('div')
  layer.className = 'modal-layer modal-fade'
  layer.dataset.modalLayer = ''
  layer.hidden = true
  layer.innerHTML = `
    <div class="glossary-backdrop"></div>
    <div class="glossary-sheet" role="dialog" aria-modal="true" tabindex="-1">
      <div class="glossary-sheet-header">
        <div class="glossary-sheet-term"></div>
        <button type="button" class="glossary-sheet-close"><div class="i-ri-close-line text-xl" aria-hidden="true"></div></button>
      </div>
      <div class="glossary-sheet-body"></div>
    </div>
  `
  const close = layer.querySelector<HTMLButtonElement>('.glossary-sheet-close')!
  close.title = closeLabel
  close.setAttribute('aria-label', closeLabel)
  close.addEventListener('click', (e) => {
    e.stopPropagation()
    setActive(null)
  })
  layer.querySelector('.glossary-backdrop')!.addEventListener('click', () => setActive(null))
  sheet = layer.querySelector<HTMLElement>('.glossary-sheet')!
  document.body.appendChild(layer)
  return { sheet, layer }
}

function renderSheet(state: GlossaryState) {
  const { sheet: sheetEl, layer: layerEl } = ensureSheet()
  sheetEl.querySelector('.glossary-sheet-term')!.textContent = state.term
  sheetEl.querySelector('.glossary-sheet-body')!.innerHTML = state.definition
  sheetEl.setAttribute('aria-label', state.term)
  if (isModalOpen(SHEET_ID)) return
  showModalLayer(layerEl)
  openModal(SHEET_ID, { element: sheetEl, trigger: state.termEl, onClose: () => setActive(null) })
}

function hideSheet() {
  if (!layer) return
  hideModalLayer(layer)
  closeModal(SHEET_ID)
}

// ---------------------------------------------------------------------------
// State machine
// ---------------------------------------------------------------------------

/**
 * A term's classes and ARIA state are derived from `active` and written in one
 * place. Hand-syncing the attribute at each transition lets a closing path
 * forget it and leave every term the reader had ever opened reading as expanded.
 */
function paintTerm(termEl: HTMLElement, state: GlossaryState | null) {
  const open = state?.termEl === termEl
  termEl.classList.toggle('is-active', open)
  termEl.classList.toggle('is-pinned', open && !!state?.pinned)
  termEl.setAttribute('aria-expanded', open ? 'true' : 'false')
}

function setActive(state: GlossaryState | null) {
  const termChanged = !!state && active?.termEl !== state.termEl
  const previous = active
  active = state

  if (previous) paintTerm(previous.termEl, state)
  if (state) paintTerm(state.termEl, state)

  if (!state) {
    hideMarginNote()
    hideSheet()
    return
  }

  if (isMobile()) {
    hideMarginNote()
    renderSheet(state)
  } else {
    hideSheet()
    renderMarginNote(state, termChanged)
  }
}

function unpin() {
  if (!active) return
  const termEl = active.termEl
  setActive({ ...active, pinned: false })
  if (closeTimeout) clearTimeout(closeTimeout)
  closeTimeout = setTimeout(() => {
    closeTimeout = null
    if (active?.termEl === termEl && !active.pinned) setActive(null)
  }, 150)
}

function stateFor(termEl: HTMLElement, pinned: boolean): GlossaryState {
  return {
    term: termEl.getAttribute('data-term') || termEl.textContent || '',
    definition: termEl.getAttribute('data-definition') || '',
    termEl,
    pinned,
  }
}

function handleClick(termEl: HTMLElement) {
  if (hoverTimeout) {
    clearTimeout(hoverTimeout)
    hoverTimeout = null
  }

  // Toggle off if clicking the same term and it's already pinned:
  // fly the pin away first, then close after 150ms.
  if (active?.termEl === termEl && active.pinned) {
    unpin()
    return
  }

  setActive(stateFor(termEl, true))
}

function handleMouseEnter(termEl: HTMLElement) {
  if (isMobile() || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
  if (leaveFrame) {
    clearTimeout(leaveFrame)
    leaveFrame = null
  }
  // Hovering the already pinned term should not unpin it. Hovering another
  // term replaces the pinned state with a regular hover preview.
  if (active?.pinned && active.termEl === termEl) return
  setActive(stateFor(termEl, false))
}

function handleMouseLeave(termEl: HTMLElement) {
  if (isMobile()) return
  if (active?.termEl === termEl && !active.pinned) {
    if (leaveFrame) clearTimeout(leaveFrame)
    leaveFrame = setTimeout(() => {
      leaveFrame = null
      if (active?.termEl === termEl && !active.pinned) setActive(null)
    }, 300)
  }
}

// ---------------------------------------------------------------------------
// Wiring
// ---------------------------------------------------------------------------

onMarkup((root) => {
  root.querySelectorAll<HTMLElement>('[data-glossary-term]').forEach((termEl) => {
    termEl.addEventListener('click', (e) => {
      e.stopPropagation()
      handleClick(termEl)
    })
    termEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.stopPropagation()
        e.preventDefault()
        handleClick(termEl)
      }
    })
    termEl.addEventListener('mouseenter', () => handleMouseEnter(termEl))
    termEl.addEventListener('mouseleave', () => handleMouseLeave(termEl))
  })

  document.addEventListener('click', (e) => {
    if (!active || active.pinned) return
    const target = e.target as HTMLElement
    if (target.closest('.glossary-term')) return
    if (target.closest('.margin-note') || target.closest('.glossary-sheet')) return
    setActive(null)
  })

  // Escape closes the desktop margin note. The mobile sheet is a modal, and
  // the modal stack owns Escape for it.
  document.addEventListener('keydown', (e) => {
    if (active && isDismissKey(e)) setActive(null)
  })

  window.addEventListener('resize', () => {
    if (!active) return
    if (isMobile()) {
      hideMarginNote()
      renderSheet(active)
    } else {
      hideSheet()
      renderMarginNote(active, false)
    }
  })
})
