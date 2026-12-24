/**
 * The phone menu disclosure (MobileMenu.astro, toggled by NavBar's
 * `.mobile-menu-btn`). Not a modal: Tab order and page scrolling stay
 * normal, so it stays out of modal-stack.ts.
 */
import { setLocaleCookie } from '../utils/locale-cookie.ts'

export function initMobileMenu(header: HTMLElement, logoLink: HTMLElement | null) {
  const button = header.querySelector<HTMLButtonElement>('[data-mobile-menu-btn]')
  const expander = header.querySelector<HTMLElement>('[data-mobile-menu-expander]')
  const panel = expander?.querySelector<HTMLElement>('#mobile-menu-panel')
  if (button && expander && panel) {
    let open = false
    const setOpen = (next: boolean) => {
      if (next === open) return
      open = next
      const label = (open ? button.dataset.labelClose : button.dataset.labelOpen) || ''
      button.textContent = label
      button.setAttribute('aria-label', label)
      button.setAttribute('aria-expanded', String(open))
      expander.classList.toggle('is-open', open)
      expander.inert = !open
      expander.setAttribute('aria-hidden', String(!open))
    }

    button.addEventListener('click', () => setOpen(!open))
    // A disclosure keeps normal Tab order and page scrolling, but the
    // site's global shortcuts must not act behind it.
    header.addEventListener('keydown', (event) => {
      if (!open) return
      event.stopPropagation()
      if (event.key === 'Escape') {
        event.preventDefault()
        setOpen(false)
        button.focus({ preventScroll: true })
      }
    })
    // Crossing to the desktop layout closes it; focus that was in the menu
    // or on its button moves to the logo rather than into nothing.
    window.matchMedia('(min-width: 768px)').addEventListener('change', (event) => {
      if (!event.matches || !open) return
      const active = document.activeElement
      const restoreFocus = active === button || panel.contains(active)
      setOpen(false)
      if (restoreFocus) logoLink?.focus({ preventScroll: true })
    })
    // Navigation closes it.
    panel
      .querySelectorAll('a')
      .forEach((link) => link.addEventListener('click', () => setOpen(false)))
    // The chips are real links, so switching locales works without
    // JavaScript; the cookie is what makes the edge agree next time.
    panel.querySelectorAll<HTMLAnchorElement>('[data-mobile-lang]').forEach((chip) => {
      chip.addEventListener('click', () => {
        const lang = chip.dataset.mobileLang
        if (lang) setLocaleCookie(lang as Parameters<typeof setLocaleCookie>[0])
        // Switching keeps the current query and hash; the link is read after
        // this listener, so updating it here carries them.
        chip.search = window.location.search
        chip.hash = window.location.hash
      })
    })
  }
}
