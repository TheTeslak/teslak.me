// The article's table of contents: the active heading follows the scroll on the desktop rail,
// and on phones the same list opens as a sheet owned by the modal stack.
import { scrollBehavior } from './dom.ts'
import { onMarkup } from './markup.ts'
import { closeModal, hideModalLayer, openModal, showModalLayer } from './modal-stack.ts'

const SHEET_ID = 'toc-sheet'

function initToc(root: HTMLElement) {
  const buttons = [...root.querySelectorAll<HTMLButtonElement>('[data-toc-id]')]
  const subheadings = buttons.filter(
    (button) => button.dataset.tocGroup !== undefined && button.classList.contains('is-h3'),
  )
  // One slot per button; a slot is empty while its part has not joined the page.
  let headings: (HTMLElement | null)[] = []
  const scrollWrapper = root.querySelector<HTMLElement>('[data-toc-scroll-wrapper]')
  const layer = document.querySelector<HTMLElement>('[data-mobile-toc-layer]')
  const sheet = layer?.querySelector<HTMLElement>('[data-mobile-toc-sheet]')
  const backdrop = layer?.querySelector<HTMLElement>('[data-mobile-toc-backdrop]')
  const sheetTrigger = document.querySelector<HTMLElement>('[data-mobile-toc-open]')
  const mobileButtons = [...(sheet?.querySelectorAll<HTMLButtonElement>('[data-toc-id]') || [])]
  let activeIndex = -1
  let ticking = false

  const setActive = (next: number) => {
    if (next === activeIndex) return
    const group = buttons[next]?.dataset.tocGroup
    if (group !== undefined && group !== buttons[activeIndex]?.dataset.tocGroup) {
      for (const button of subheadings) button.hidden = button.dataset.tocGroup !== group
    }
    activeIndex = next
    buttons.forEach((button, index) => {
      const active = index === next
      button.classList.toggle('is-active', active)
      if (active) button.setAttribute('aria-current', 'true')
      else button.removeAttribute('aria-current')
    })
    mobileButtons.forEach((button, index) => {
      const active = index === next
      button.classList.toggle('is-active', active)
      if (active) button.setAttribute('aria-current', 'true')
      else button.removeAttribute('aria-current')
    })

    if (next >= 0 && scrollWrapper) {
      const active = buttons[next]
      const target = Math.max(
        0,
        active.offsetTop + (active.offsetHeight - scrollWrapper.clientHeight) / 2,
      )
      scrollWrapper.scrollTo({ top: target, behavior: scrollBehavior() })
    }
  }

  const update = () => {
    ticking = false
    const threshold = window.scrollY + window.innerHeight * 0.3
    let next = -1
    headings.forEach((heading, index) => {
      if (!heading) return
      const offset = heading.getBoundingClientRect().top + window.scrollY
      if (offset <= threshold) next = index
    })
    setActive(next)
  }
  const scheduleUpdate = () => {
    if (ticking) return
    ticking = true
    requestAnimationFrame(update)
  }

  const scrollToHeading = async ({ dataset }: HTMLElement, fromSheet = false) => {
    // A selection closes the sheet first — the stack restores the page and
    // returns focus to the trigger — and scrolls one tick later.
    if (fromSheet) {
      closeSheet()
      await Promise.resolve()
    }
    const target = document.getElementById(dataset.tocId || '')
    if (!target) {
      if (dataset.tocHref) window.location.assign(dataset.tocHref)
      return
    }
    window.scrollTo({
      top: target.getBoundingClientRect().top + window.scrollY - 40,
      behavior: scrollBehavior(),
    })
  }

  buttons.forEach((button) => button.addEventListener('click', () => scrollToHeading(button)))
  mobileButtons.forEach((button) =>
    button.addEventListener('click', () => scrollToHeading(button, true)),
  )
  window.addEventListener('scroll', scheduleUpdate, { passive: true })
  window.addEventListener('resize', scheduleUpdate, { passive: true })
  window.addEventListener(
    'mousemove',
    (event) => root.classList.toggle('is-near', event.clientX <= 240),
    { passive: true },
  )

  const resizeObserver = new ResizeObserver(scheduleUpdate)
  resizeObserver.observe(document.body)

  function openSheet() {
    if (!layer || !sheet) return
    showModalLayer(layer)
    openModal(SHEET_ID, { element: sheet, trigger: sheetTrigger, onClose: closeSheet })
  }

  /** Every close path: button, backdrop, selection, Escape (via the stack), page hide. */
  function closeSheet() {
    if (!layer) return
    hideModalLayer(layer)
    closeModal(SHEET_ID)
  }

  sheetTrigger?.addEventListener('click', openSheet)
  sheet?.querySelector('[data-mobile-toc-close]')?.addEventListener('click', () => closeSheet())
  backdrop?.addEventListener('click', () => closeSheet())
  // Late layout (fonts, images) moves the headings; recheck twice.
  window.setTimeout(scheduleUpdate, 300)
  window.setTimeout(scheduleUpdate, 1500)

  onMarkup(() => {
    headings = buttons.map((button) => document.getElementById(button.dataset.tocId || ''))
    update()
  })
}

document.querySelectorAll<HTMLElement>('[data-scroll-toc]').forEach(initToc)
