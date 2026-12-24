/**
 * Everything that opens the photo viewer.
 *
 * **Collections** — `.photos[data-photo-collection]`, server-rendered by
 * `src/utils/photo-markup.ts` (the `/photos` grid, `<PhotoShowcase>` grids and
 * carousels). Each photo is a `<button type="button" aria-haspopup="dialog">`
 * around an `<img data-photo-index data-photo-full width height>`; this
 * controller reads the items from that markup, opens the viewer at the
 * clicked index, warms the original on intentional hover/focus, tracks each
 * thumbnail's load state (grid: blurhash dropped on load, failure text and
 * label on error) and, on carousels, turns a plain vertical wheel into
 * horizontal scrolling.
 *
 * **Prose images** — every `main .prose img` that is not
 * `.no-preview` and not inside a link, button or collection becomes a keyboard
 * control (`tabindex=0`, `role=button`, `aria-haspopup=dialog`, label = alt or
 * "View image"; Enter and Space click it). A click opens it only if the image
 * is connected, decoded (`naturalWidth > 0`) and did not move within 50 ms
 * (a tap that landed during a layout shift). The caption is the figure's
 * `figcaption` or the alt; `filter` classes (`dark:filter-invert`) go along.
 * An image with a `srcset` opens its `data-photo-full` original, not the
 * variant on screen.
 */
import type { LightboxItem } from './photo-viewer'
import { onMarkup } from './markup'
import { loadPhotoViewer, loadPhotoViewerShell } from './photo-loading'
import { cancelPhotoPrefetch, prefetchOnFocus, prefetchOnPointerEnter } from './photo-prefetch'

/**
 * `openLightbox` from the lazily loaded viewer shell. Both chunks are
 * requested at once: the shell puts up the overlay and its loading state,
 * PhotoSwipe follows (and is usually warm from hover or focus already).
 */
function openLightbox(items: LightboxItem[], index: number, trigger: HTMLElement) {
  void loadPhotoViewer().catch(() => {})
  loadPhotoViewerShell().then(
    (viewer) => {
      // A navigation may have replaced the page while the shell loaded.
      if (trigger.isConnected) viewer.openLightbox(items, index, trigger)
    },
    (error) => console.error('Unable to open image viewer', error),
  )
}

function collectionItems(root: HTMLElement): LightboxItem[] {
  return [...root.querySelectorAll<HTMLImageElement>('img[data-photo-index]')].map((image) => ({
    url: image.dataset.photoFull ?? image.src,
    thumbnailUrl: image.getAttribute('src') ?? undefined,
    width: Number(image.getAttribute('width')),
    height: Number(image.getAttribute('height')),
    alt: image.alt || image.dataset.photoId,
    title: image.alt || undefined,
    name: image.dataset.photoId,
  }))
}

/** Grid only (carousels have no failure state). */
function markSettled(root: HTMLElement, image: HTMLImageElement) {
  const button = image.closest<HTMLElement>('button.photo-hover')
  if (!button) return
  const failed = !image.naturalWidth
  if (failed) {
    delete button.dataset.loaded
    button.dataset.failed = ''
  } else {
    delete button.dataset.failed
    button.dataset.loaded = ''
  }
  const error = root.dataset.labelError
  const label = button.dataset.label
  if (error && label) button.setAttribute('aria-label', failed ? `${label}. ${error}` : label)
}

function onWheel(this: HTMLElement, event: WheelEvent) {
  // Only a plain vertical wheel becomes horizontal; trackpads, Shift+wheel
  // and zoom gestures keep their native meaning.
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.deltaX !== 0) return
  if (this.scrollLeft <= 0 && event.deltaY <= 0) return
  if (this.scrollLeft >= this.scrollWidth - this.clientWidth && event.deltaY > 0) return
  const delta =
    event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? this.clientWidth : 1)
  this.scrollTo({ left: this.scrollLeft + delta })
  event.preventDefault()
}

function initCollection(root: HTMLElement) {
  for (const button of root.querySelectorAll<HTMLButtonElement>('button.photo-hover')) {
    const image = button.querySelector<HTMLImageElement>('img[data-photo-index]')
    if (!image) continue
    const url = image.dataset.photoFull ?? image.src
    button.addEventListener('click', () => {
      openLightbox(collectionItems(root), Number(image.dataset.photoIndex), button)
    })
    button.addEventListener('pointerenter', (event) => prefetchOnPointerEnter(url, event))
    button.addEventListener('pointerleave', cancelPhotoPrefetch)
    button.addEventListener('focus', (event) => prefetchOnFocus(url, event))
    button.addEventListener('blur', cancelPhotoPrefetch)
  }
  if (root.dataset.labelError !== undefined) {
    // `load`/`error` do not bubble; capture them on the collection.
    const onSettled = (event: Event) => {
      if (event.target instanceof HTMLImageElement && event.target.dataset.photoIndex)
        markSettled(root, event.target)
    }
    root.addEventListener('load', onSettled, true)
    root.addEventListener('error', onSettled, true)
    for (const image of root.querySelectorAll<HTMLImageElement>('img[data-photo-index]'))
      if (image.complete) markSettled(root, image)
  }
  if (root.dataset.photoCollection === 'slide')
    root.addEventListener('wheel', onWheel, { passive: false })
}

function prepareImageTriggers(root: ParentNode) {
  for (const image of root.querySelectorAll<HTMLImageElement>('main .prose img:not(.no-preview)')) {
    if (image.closest('a, button, .photos')) continue
    image.tabIndex = 0
    image.setAttribute('role', 'button')
    image.setAttribute('aria-haspopup', 'dialog')
    image.setAttribute('aria-label', image.alt || 'View image')
  }
}

function rectCenter(element: HTMLElement) {
  const rect = element.getBoundingClientRect()
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
}

async function onProseImageClick(event: MouseEvent) {
  const path = event.composedPath()
  const first = path[0]
  if (!(first instanceof HTMLImageElement)) return
  if (first.classList.contains('no-preview')) return
  if (path.some((el) => el instanceof HTMLElement && ['A', 'BUTTON'].includes(el.tagName))) return
  if (path.some((el) => el instanceof HTMLElement && el.closest('.photos'))) return
  if (!path.some((el) => el instanceof HTMLElement && el.classList.contains('prose'))) return

  // Do not open an image that is moving (mainly mobile: a tap during a
  // layout shift lands on whatever slid under the finger).
  const position = rectCenter(first)
  await new Promise((resolve) => setTimeout(resolve, 50))
  const moved = rectCenter(first)
  if (
    !first.isConnected ||
    !first.naturalWidth ||
    Math.abs(position.x - moved.x) > 1 ||
    Math.abs(position.y - moved.y) > 1
  )
    return

  const caption =
    first.closest('figure')?.querySelector('figcaption')?.textContent || first.alt || ''
  // With a `srcset`, `currentSrc` is the variant chosen for the column and the
  // natural size is that variant's; the viewer wants the original
  // (`data-photo-full`, rehype-image-figures.ts) at its own size.
  const full = first.dataset.photoFull
  openLightbox(
    [
      {
        url: full ?? (first.currentSrc || first.src),
        width: (full && Number(first.getAttribute('width'))) || first.naturalWidth,
        height: (full && Number(first.getAttribute('height'))) || first.naturalHeight,
        alt: first.alt,
        title: caption,
        classes: first.className
          .split(/\s+/)
          .filter((name) => name.includes('filter'))
          .join(' '),
      },
    ],
    0,
    first,
  )
}

function onProseImageKeydown(event: KeyboardEvent) {
  if (
    (event.key === 'Enter' || event.key === ' ') &&
    event.target instanceof HTMLImageElement &&
    event.target.getAttribute('role') === 'button'
  ) {
    event.preventDefault()
    event.target.click()
  }
}

onMarkup((root) => {
  root.querySelectorAll<HTMLElement>('.photos[data-photo-collection]').forEach(initCollection)
  prepareImageTriggers(root)
})
document.addEventListener('click', onProseImageClick)
document.addEventListener('keydown', onProseImageKeydown)
