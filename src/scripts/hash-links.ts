/**
 * In-page `#` links inside an article.
 *
 * - A plain left click on a same-page `#hash` link inside the article swaps
 *   the URL's hash with `replaceState` (no history entry, no `hashchange`)
 *   and smooth-scrolls the target to 40px below the viewport top.
 * - `hashchange` (Back/Forward between hashes, a typed hash) does the same.
 * - A hash in the URL when the page loads is re-applied after a tick, and
 *   once more a second later if the target was not there yet, so late layout
 *   (images, embeds) does not leave it off by a screenful.
 *
 * The scroll follows the same motion preference as the table of contents.
 * Sources back-references keep their own handler in markdown-interactions.ts.
 */
import { scrollBehavior } from './dom.ts'

const OFFSET = 40

function scrollToHash() {
  const { hash } = window.location
  if (!hash) return false
  let id: string
  try {
    id = decodeURIComponent(hash.slice(1))
  } catch {
    return false
  }
  const target = id && document.getElementById(id)
  if (!target) return false
  window.scrollTo({
    top: window.scrollY + target.getBoundingClientRect().top - OFFSET,
    behavior: scrollBehavior(),
  })
  return true
}

function init(root: HTMLElement) {
  root.addEventListener('click', (event) => {
    const link = (event.target as Element | null)?.closest<HTMLAnchorElement>('a[href]')
    if (
      event.defaultPrevented ||
      !link ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      link.target === '_blank' ||
      link.rel === 'external' ||
      link.hasAttribute('download') ||
      // The back-reference handler is delegated from `document` and would run
      // after this one, so step aside.
      link.classList.contains('source-backref')
    )
      return

    const url = new URL(link.href, window.location.href)
    if (url.origin !== window.location.origin) return
    if (!url.hash || url.pathname !== window.location.pathname) return

    event.preventDefault()
    // Keep the entry's state; only the URL changes.
    window.history.replaceState(window.history.state, '', url.hash)
    scrollToHash()
  })

  window.addEventListener('hashchange', scrollToHash)

  setTimeout(() => {
    if (!scrollToHash()) setTimeout(scrollToHash, 1000)
  }, 1)
}

document.querySelectorAll<HTMLElement>('[data-hash-links]').forEach(init)
