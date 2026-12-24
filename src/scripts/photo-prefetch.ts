/**
 * Speculative warm-up for gallery and carousel photos.
 *
 * Only intentional interest counts: a mouse hover on a hover-capable fine
 * pointer, or keyboard focus (`:focus-visible`), held for 120 ms. Then the
 * viewer is warmed (the same `loadPhotoViewer()` the real open uses) and the
 * original joins the shared queue in `photo-loading.ts`, which refuses on
 * hidden tabs, Save-Data, 2G and < 1 Mbps. Leaving, blurring, a network or
 * visibility change, or any modal opening cancels whatever is still queued.
 *
 * One hover can be pending at a time, so the state is module-wide rather than
 * per gallery; the listeners are on `document`.
 */
import { isModalOpen } from './modal-stack'
import {
  canPrefetchPhotos,
  getPhotoConnection,
  loadPhotoViewer,
  loadPhotoViewerShell,
  queuePhotoPrefetch,
} from './photo-loading'

/** Asks the modal stack, so the viewer shell need not be loaded to answer. */
const isLightboxOpen = () => isModalOpen('lightbox')

const canHover = window.matchMedia('(hover: hover) and (pointer: fine)')
let timer: ReturnType<typeof setTimeout> | undefined
let cancelQueued: (() => void) | undefined

export function cancelPhotoPrefetch() {
  clearTimeout(timer)
  cancelQueued?.()
  cancelQueued = undefined
}

function prepare(url: string) {
  cancelPhotoPrefetch()
  if (!canPrefetchPhotos() || isLightboxOpen()) return
  timer = setTimeout(() => {
    if (!canPrefetchPhotos() || isLightboxOpen()) return
    // Warm the gesture engine in parallel; actual opening reports any failure.
    void loadPhotoViewerShell().catch(() => {})
    void loadPhotoViewer().catch(() => {})
    const image = new Image()
    cancelQueued = queuePhotoPrefetch(url, image, () => {
      image.src = url
    })
  }, 120)
}

export function prefetchOnPointerEnter(url: string, event: PointerEvent) {
  cancelPhotoPrefetch()
  if (event.pointerType === 'mouse' && canHover.matches) prepare(url)
}

export function prefetchOnFocus(url: string, event: FocusEvent) {
  if ((event.currentTarget as HTMLElement).matches(':focus-visible')) prepare(url)
}

getPhotoConnection()?.addEventListener?.('change', cancelPhotoPrefetch)
document.addEventListener('visibilitychange', cancelPhotoPrefetch)
document.addEventListener('modal:change', (event) => {
  if (event.detail.open) cancelPhotoPrefetch()
})
