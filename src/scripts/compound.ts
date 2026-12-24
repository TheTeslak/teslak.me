/**
 * Joins a compound article. The page serves one part, which is what a crawler
 * and a reader without JavaScript get; this loads the others once and puts them
 * above and below, without moving the text on screen. From then on the address,
 * the title and the language links name the part being read.
 *
 * The address is replaced, never pushed: Back leaves the article. A reload
 * therefore opens the page of the part being read, and the reader's place in it
 * is kept in the history entry, because the browser restores a scroll offset
 * before the parts above are there.
 */
import { scrollBehavior } from './dom.ts'
import { aimLanguageLinks } from './language-links.ts'
import { announceMarkup, joinedId } from './markup.ts'

/** The line the text being read has crossed; the table of contents uses the same. */
const READING_LINE = 0.3
const HEADING_OFFSET = 40
/** Safari throws after 100 history calls in 30 seconds, so the place is saved at rest. */
const SETTLE_MS = 250
const ID_REFS = ['for', 'aria-controls', 'aria-labelledby', 'aria-describedby']

interface Place {
  part: string
  /** The top of the part, relative to the viewport. */
  top: number
}

const slugOf = (section: HTMLElement) => section.dataset.part || ''
const topOf = (element: Element) => element.getBoundingClientRect().top

function scrollToTop(element: Element, top: number, behavior: ScrollBehavior = 'instant') {
  window.scrollTo({ top: window.scrollY + topOf(element) - top, behavior })
}

/** Gives a loaded part ids of its own and links that work from any part's page. */
function adopt(section: HTMLElement) {
  const slug = slugOf(section)
  section.dataset.joined = ''
  for (const element of section.querySelectorAll('[id]')) element.id = joinedId(slug, element.id)
  for (const name of ID_REFS) {
    for (const element of section.querySelectorAll(`[${name}]`)) {
      const ids = (element.getAttribute(name) ?? '').split(/\s+/).filter(Boolean)
      element.setAttribute(name, ids.map((id) => joinedId(slug, id)).join(' '))
    }
  }
  for (const link of section.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')) {
    const id = decodeURIComponent(link.hash.slice(1))
    // A source's back-reference looks its target up by the hash itself.
    link.setAttribute(
      'href',
      link.classList.contains('source-backref')
        ? `#${joinedId(slug, id)}`
        : `${section.dataset.path}#${id}`,
    )
  }
}

async function loadParts(url: string) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`[compound] ${url}: ${response.status}`)
  const parsed = new DOMParser().parseFromString(await response.text(), 'text/html')
  // Scripts and styles the fragment brought along are on the page already.
  parsed.querySelectorAll('script, style, link').forEach((element) => element.remove())
  return [...parsed.querySelectorAll<HTMLElement>('[data-part]')].map((section) =>
    document.importNode(section, true),
  )
}

function savedPlace(slug: string): Place | undefined {
  const [navigation] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
  if (navigation?.type !== 'reload' && navigation?.type !== 'back_forward') return undefined
  const place = (window.history.state as { place?: Place } | null)?.place
  return place?.part === slug ? place : undefined
}

async function init(root: HTMLElement) {
  const own = root.querySelector<HTMLElement>('[data-part]')
  if (!own || !root.dataset.compound) return
  const place = savedPlace(slugOf(own))
  const siteTitle = document.title.slice((own.dataset.partTitle ?? '').length)

  window.history.scrollRestoration = 'manual'
  if (place) scrollToTop(own, place.top)
  // A reader who has started to scroll is not taken back to the hash.
  let touched = false
  for (const type of ['wheel', 'touchmove', 'keydown']) {
    window.addEventListener(type, () => (touched = true), { once: true, passive: true })
  }

  const sections = await loadParts(root.dataset.compound)
  const index = sections.findIndex((section) => slugOf(section) === slugOf(own))
  if (index < 0) return
  sections.forEach((section, i) => i !== index && adopt(section))
  sections[index] = own

  // Chrome's own scroll anchoring would correct for the text above a second time.
  const { style } = document.documentElement
  style.setProperty('overflow-anchor', 'none')
  const before = topOf(own)
  own.before(...sections.slice(0, index))
  own.after(...sections.slice(index + 1))
  root.querySelector('[data-part-fallback]')?.remove()
  sections.forEach((section) => section !== own && announceMarkup(section))
  const wanted = touched || !place ? before : place.top
  const target =
    !place && !touched && document.getElementById(decodeURIComponent(location.hash.slice(1)))
  if (target && own.contains(target)) scrollToTop(target, HEADING_OFFSET)
  else scrollToTop(own, wanted)
  setTimeout(() => {
    style.removeProperty('overflow-anchor')
  }, SETTLE_MS)

  let current = own
  function setAddress(section: HTMLElement, hash = '') {
    const { path = '', partTitle } = section.dataset
    const state = {
      ...window.history.state,
      place: { part: slugOf(section), top: topOf(section) } satisfies Place,
    }
    window.history.replaceState(state, '', `${path}${location.search}${hash}`)
    if (section === current) return
    current = section
    document.title = `${partTitle}${siteTitle}`
    aimLanguageLinks(path)
  }

  const savePlace = () => setAddress(current, location.hash)

  let ticking = false
  let settled: ReturnType<typeof setTimeout> | undefined
  function onScroll() {
    clearTimeout(settled)
    settled = setTimeout(savePlace, SETTLE_MS)
    if (ticking) return
    ticking = true
    requestAnimationFrame(() => {
      ticking = false
      const line = window.innerHeight * READING_LINE
      const read = sections.findLast((section) => topOf(section) <= line) ?? sections[0]
      if (read !== current) setAddress(read)
    })
  }
  window.addEventListener('scroll', onScroll, { passive: true })

  // A link to a part, or to a heading in one, scrolls there: the text is on the page.
  function onClick(event: MouseEvent) {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    const link = (event.target as Element | null)?.closest<HTMLAnchorElement>('main a[href]')
    if (!link || link.target === '_blank' || link.matches('.source-backref, [download]')) return
    const section = sections.find((part) => part.dataset.path === link.pathname)
    if (!section || link.origin !== location.origin) return
    const id = decodeURIComponent(link.hash.slice(1))
    const anchor = id
      ? document.getElementById(section === own ? id : joinedId(slugOf(section), id))
      : section
    if (!anchor) return
    event.preventDefault()
    scrollToTop(anchor, HEADING_OFFSET, scrollBehavior())
  }
  document.addEventListener('click', onClick, { capture: true })
}

document.querySelectorAll<HTMLElement>('[data-compound]').forEach((root) => {
  init(root).catch((error) => console.error(error))
})
