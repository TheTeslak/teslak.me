/** The header's copy-link button (CopyLinkButton.astro): copies the canonical URL, confirms for 2 s. */
import { getCanonicalUrl } from '../utils/site.ts'
import { copyText } from './clipboard.ts'

document.querySelectorAll<HTMLButtonElement>('[data-copy-link]').forEach((btn) => {
  const initialTitle = btn.getAttribute('title') || ''
  const copiedTitle = btn.dataset.copiedTitle || initialTitle
  let timer: ReturnType<typeof setTimeout> | undefined
  btn.addEventListener('click', async () => {
    // The canonical address, not the one in the bar (no query, no hash); a failed copy shows nothing.
    if (!(await copyText(getCanonicalUrl(window.location.pathname)))) return
    btn.classList.add('is-copied')
    btn.setAttribute('title', copiedTitle)
    const iconSpan = btn.querySelector('span[class*="i-ri-"]')
    if (iconSpan)
      iconSpan.className = iconSpan.className.replace('i-ri-links-line', 'i-ri-check-line')
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => {
      btn.classList.remove('is-copied')
      btn.setAttribute('title', initialTitle)
      if (iconSpan)
        iconSpan.className = iconSpan.className.replace('i-ri-check-line', 'i-ri-links-line')
    }, 2000)
  })
})
