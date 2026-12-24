/**
 * Inline explainer popovers (`<Popover>` in content, markup from
 * src/markdown/components) and InfoPopover.astro.
 *
 * The trigger sits inside a paragraph, so the surface cannot live next to it:
 * an absolutely positioned bubble would be clipped by the article's overflow
 * and its width would be bounded by the paragraph. So the content moves into
 * a `position: fixed` element appended to `<body>` while the popover is open,
 * and is taken back down when it closes.
 */

const VIEWPORT_GUTTER = 14
const TRIGGER_GAP = 6
const LEAVE_TIMEOUT = 400

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

class InfoPopover extends HTMLElement {
  private trigger!: HTMLElement
  private content!: HTMLElement
  private surface?: HTMLElement
  private open = false
  private placement: 'top' | 'bottom' = 'bottom'
  private positionFrame?: number
  private leaveTimer?: ReturnType<typeof setTimeout>
  /** Aborted on close: every listener the open state needs lives on it. */
  private session?: AbortController
  /** Tears down the surface that is currently fading out, if there is one. */
  private finishLeave?: () => void

  connectedCallback() {
    const trigger = this.querySelector<HTMLElement>('.info-popover-trigger')
    const content = this.querySelector<HTMLElement>('.info-popover-content')
    if (!trigger || !content) return
    this.trigger = trigger
    this.content = content

    if (this.dataset.bound === 'true') return
    this.dataset.bound = 'true'
    this.trigger.addEventListener('click', (event) => {
      event.preventDefault()
      this.toggle()
    })
  }

  disconnectedCallback() {
    this.close(false)
  }

  private toggle() {
    if (this.open) this.close()
    else this.show()
  }

  private show() {
    if (this.open) return
    this.open = true

    // The surface from the previous open may still be fading out, and the new
    // one carries the same `id`. Two nodes with one id means `aria-describedby`
    // resolves to whichever comes first in the document — the dying one. Drop
    // it now instead of waiting for its timer.
    this.finishLeave?.()

    const label = this.dataset.label || ''
    const id = this.trigger.getAttribute('aria-controls') || 'info-popover'

    const surface = document.createElement('div')
    surface.id = id
    surface.className = `info-popover-surface is-${this.placement}`
    surface.setAttribute('role', 'region')
    if (label) surface.setAttribute('aria-label', label)

    const body = document.createElement('div')
    body.id = `${id}-body`
    body.className = 'info-popover-body'
    body.append(...Array.from(this.content.cloneNode(true).childNodes))
    surface.append(body)
    document.body.append(surface)
    this.surface = surface

    this.trigger.classList.add('is-open')
    this.trigger.setAttribute('aria-expanded', 'true')
    this.trigger.setAttribute('aria-describedby', body.id)

    this.position()
    // Two frames: one for the browser to accept the pre-transition state, one
    // to flip to the open state so the entrance actually animates.
    requestAnimationFrame(() => requestAnimationFrame(() => surface.classList.add('is-open')))

    const session = new AbortController()
    this.session = session
    const { signal } = session
    document.addEventListener('pointerdown', (e) => this.onPointerDown(e), { signal })
    document.addEventListener('keydown', (e) => this.onKeydown(e), { signal })
    window.addEventListener('resize', () => this.schedulePosition(false), { signal })
    window.addEventListener('scroll', () => this.onViewportScroll(), { capture: true, signal })
  }

  private close(restoreFocus = true) {
    if (!this.open) return
    this.open = false

    this.session?.abort()
    this.session = undefined
    if (this.positionFrame != null) cancelAnimationFrame(this.positionFrame)
    this.positionFrame = undefined

    this.trigger.classList.remove('is-open')
    this.trigger.setAttribute('aria-expanded', 'false')
    this.trigger.removeAttribute('aria-describedby')

    const surface = this.surface
    this.surface = undefined
    if (surface) {
      const leaving = new AbortController()
      const remove = () => {
        leaving.abort()
        if (this.leaveTimer) clearTimeout(this.leaveTimer)
        this.leaveTimer = undefined
        this.finishLeave = undefined
        surface.remove()
      }
      this.finishLeave = remove
      surface.classList.remove('is-open')
      // `transitionend` bubbles. The body holds arbitrary content, so a link
      // or anything else with a transition of its own could spend a
      // `once: true` listener and cut the leave short; only the surface's own
      // transition ends it. The timer covers the case where none runs at all.
      surface.addEventListener(
        'transitionend',
        (event) => {
          if (event.target === surface) remove()
        },
        { signal: leaving.signal },
      )
      this.leaveTimer = setTimeout(remove, LEAVE_TIMEOUT)
    }

    if (restoreFocus) this.trigger.focus({ preventScroll: true })
  }

  /**
   * Prefers below the trigger, flips above when the surface does not fit and
   * there is more room up there, and clamps to the viewport on both axes.
   * `--popover-origin-x/y` put the scale transform's origin at the trigger, so
   * the bubble appears to grow out of it even after clamping.
   *
   * On scroll only the vertical position is recomputed: re-centering
   * horizontally while the page moves reads as drift.
   */
  private position(isScroll = false) {
    const surface = this.surface
    if (!this.open || !surface) return

    const rect = this.trigger.getBoundingClientRect()
    const width = surface.offsetWidth
    const height = surface.offsetHeight
    const spaceBelow = window.innerHeight - rect.bottom - TRIGGER_GAP - VIEWPORT_GUTTER
    const spaceAbove = rect.top - TRIGGER_GAP - VIEWPORT_GUTTER

    this.placement = height > spaceBelow && spaceAbove > spaceBelow ? 'top' : 'bottom'
    surface.classList.toggle('is-top', this.placement === 'top')
    surface.classList.toggle('is-bottom', this.placement === 'bottom')

    const desiredTop =
      this.placement === 'top' ? rect.top - height - TRIGGER_GAP : rect.bottom + TRIGGER_GAP
    const maxTop = Math.max(VIEWPORT_GUTTER, window.innerHeight - height - VIEWPORT_GUTTER)
    const top = Math.min(Math.max(desiredTop, VIEWPORT_GUTTER), maxTop)

    surface.style.top = `${Math.round(top)}px`
    surface.style.setProperty('--popover-origin-y', this.placement === 'top' ? '100%' : '0%')

    if (isScroll) return

    const triggerCenter = rect.left + rect.width / 2
    const maxLeft = Math.max(VIEWPORT_GUTTER, window.innerWidth - width - VIEWPORT_GUTTER)
    const left = Math.min(Math.max(triggerCenter - width / 2, VIEWPORT_GUTTER), maxLeft)
    const originX = Math.min(Math.max(triggerCenter - left, 12), width - 12)

    surface.style.left = `${Math.round(left)}px`
    surface.style.setProperty('--popover-origin-x', `${Math.round(originX)}px`)
  }

  private schedulePosition(isScroll: boolean) {
    if (!this.open) return
    if (this.positionFrame != null) cancelAnimationFrame(this.positionFrame)
    this.positionFrame = requestAnimationFrame(() => {
      this.positionFrame = undefined
      this.position(isScroll)
    })
  }

  private onViewportScroll() {
    const rect = this.trigger.getBoundingClientRect()
    // Scrolled past the trigger: the bubble has nothing left to point at.
    if (rect.bottom < 0 || rect.top > window.innerHeight) {
      this.close(false)
      return
    }
    this.schedulePosition(true)
  }

  private onPointerDown(event: PointerEvent) {
    const path = event.composedPath()
    if (path.includes(this.trigger) || (this.surface && path.includes(this.surface))) return
    this.close(false)
  }

  /**
   * Escape closes and returns focus. Tab keeps focus inside the pair
   * (trigger ⇄ surface) instead of jumping to whatever follows in the DOM,
   * which for a body-appended node is the end of the document.
   */
  private onKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault()
      this.close()
      return
    }
    if (event.key !== 'Tab' || !this.surface) return

    const focusables = Array.from(this.surface.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
      (el) => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true',
    )
    if (!focusables.length) return

    const active = document.activeElement
    const first = focusables[0]
    const last = focusables[focusables.length - 1]

    if (active === this.trigger && !event.shiftKey) {
      event.preventDefault()
      first.focus()
    } else if (active === first && event.shiftKey) {
      event.preventDefault()
      this.trigger.focus()
    } else if (active === last && !event.shiftKey) {
      event.preventDefault()
      this.trigger.focus()
    }
  }
}

if (!customElements.get('info-popover')) customElements.define('info-popover', InfoPopover)

export {}
