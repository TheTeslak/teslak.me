/**
 * The mobile action bar (`MobileActionBar.astro`): back-to-top after 400 px,
 * copy-link with truthful feedback, and `aria-hidden` while a modal is open
 * (the CSS hides it through `html[data-modal-open]`). The contents button is
 * wired by `scroll-progress-toc.ts`, which owns the sheet it opens.
 */
import { getCanonicalUrl } from '../utils/site.ts'
import { copyText } from './clipboard.ts'
import { scrollBehavior } from './dom.ts'
import { isAnyModalOpen } from './modal-stack.ts'

const COPIED_MS = 2000
const TO_TOP_AFTER = 400

function init(bar: HTMLElement) {
  const toTop = bar.querySelector<HTMLButtonElement>('[data-mobile-to-top]')
  const copy = bar.querySelector<HTMLButtonElement>('[data-mobile-copy]')
  const icon = copy?.querySelector<HTMLElement>('[data-mobile-copy-icon]')
  const link = bar.dataset.labelLink || ''
  const copied = bar.dataset.labelCopied || ''
  let copiedTimer: ReturnType<typeof setTimeout> | undefined

  const syncToTop = () => {
    if (toTop) toTop.hidden = window.scrollY <= TO_TOP_AFTER
  }
  const syncModal = () => {
    if (isAnyModalOpen()) bar.setAttribute('aria-hidden', 'true')
    else bar.removeAttribute('aria-hidden')
  }

  const setCopied = (state: boolean) => {
    if (!copy) return
    copy.classList.toggle('is-copied', state)
    copy.title = state ? copied : link
    copy.setAttribute('aria-label', state ? copied : link)
    icon?.classList.toggle('i-ri-check-line', state)
    icon?.classList.toggle('i-ri-links-line', !state)
  }

  toTop?.addEventListener('click', () => window.scrollTo({ top: 0, behavior: scrollBehavior() }))
  copy?.addEventListener('click', async () => {
    if (!(await copyText(getCanonicalUrl(location.pathname)))) return
    setCopied(true)
    clearTimeout(copiedTimer)
    copiedTimer = setTimeout(setCopied, COPIED_MS, false)
  })
  window.addEventListener('scroll', syncToTop, { passive: true })
  document.addEventListener('modal:change', syncModal)
  syncToTop()
  syncModal()
}

document.querySelectorAll<HTMLElement>('[data-mobile-action-bar]').forEach(init)
