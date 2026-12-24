/* Background art selection: which style the page's art container shows, and when it mounts.

   Frontmatter `art` (any value, `random` included) only makes a page
   art-capable: the layout then renders one empty `<div data-art
   data-art-style>`. Art is off by default; the reader's choice from ↑/↓ lives
   in `localStorage['dg-art-override']` and applies on every art page until F5
   sets it back to `none`. The engines (`src/components/art`) are loaded only
   once a style other than `none` is shown. */

export const artStyles = ['none', 'plum', 'cellular', 'topography'] as const
export type ArtStyle = (typeof artStyles)[number]

const STORAGE_KEY = 'dg-art-override'
/** The page's art container once it has mounted (see `mountArt`). */
export const ART_READY = '[data-art][data-art-ready]'
/* Includes short touch viewports, so rotating a phone does not enable Life. */
const cellularDisabled = window.matchMedia(
  '(max-width: 767px), (max-height: 767px) and (pointer: coarse)',
)

function readOverride() {
  try {
    return localStorage.getItem(STORAGE_KEY) || ''
  } catch {
    return ''
  }
}

/* In memory as well, so the choice still works for the session when storage is blocked. */
let override = readOverride()

function isArtStyle(value: string): value is ArtStyle {
  return (artStyles as readonly string[]).includes(value)
}

export function activeArtStyle(): ArtStyle {
  return isArtStyle(override) ? override : 'none'
}

let engines: Promise<unknown> | undefined
function loadEngines() {
  engines ??= import('~/components/art/index.ts').catch((error) => {
    engines = undefined
    console.error('Unable to load background art', error)
  })
}

/** Make the page's art container show the active style. Idempotent. */
export function renderArt() {
  const container = document.querySelector<HTMLElement>(ART_READY)
  if (!container) return
  const style = activeArtStyle()
  container.dataset.artStyle = style
  const shown = style !== 'none' && !(style === 'cellular' && cellularDisabled.matches)
  const tag = shown ? `art-${style}` : ''
  if (container.firstElementChild?.localName === tag) return
  if (!shown) {
    if (container.firstElementChild) container.replaceChildren()
    return
  }
  loadEngines()
  container.replaceChildren(document.createElement(tag))
}

function setOverride(style: ArtStyle) {
  override = style
  try {
    localStorage.setItem(STORAGE_KEY, style)
  } catch {}
  renderArt()
}

/** ↓ steps none → plum → cellular → topography → none; ↑ the reverse. */
export function cycleArt(direction: 'up' | 'down') {
  const container = document.querySelector<HTMLElement>(ART_READY)
  if (!container) return
  const current = override || container.dataset.artStyle || container.dataset.art || ''
  const idx = artStyles.indexOf(current as ArtStyle)
  const next =
    direction === 'down'
      ? (idx + 1) % artStyles.length
      : (idx - 1 + artStyles.length) % artStyles.length
  setOverride(artStyles[next])
}

/** F5: back to the default, which is no art. */
export function resetArt() {
  setOverride('none')
}

cellularDisabled.addEventListener('change', renderArt)
window.addEventListener('storage', (event) => {
  if (event.key !== STORAGE_KEY && event.key !== null) return
  override = readOverride()
  renderArt()
})
// A page restored from the back/forward cache missed any ↑/↓/F5 pressed on
// the pages visited since (`storage` only reaches other documents).
window.addEventListener('pageshow', (event) => {
  if (!event.persisted) return
  override = readOverride()
  renderArt()
})
/**
 * The art container counts as mounted only once the browser is idle after load
 * (`requestIdleCallback`, 2 s timeout; 500 ms without it), so art never
 * competes with the first render — and its `art-enter` fade starts then. The
 * container is server-rendered, so "mounting" is marking it ready and giving
 * it the fade class; until then it is inert.
 */
function mountArt() {
  const container = document.querySelector<HTMLElement>('[data-art]')
  if (!container) return
  const enable = () => {
    container.dataset.artReady = ''
    container.classList.add('art-enter')
    renderArt()
  }
  if ('requestIdleCallback' in window) window.requestIdleCallback(enable, { timeout: 2000 })
  else setTimeout(enable, 500)
}

mountArt()
