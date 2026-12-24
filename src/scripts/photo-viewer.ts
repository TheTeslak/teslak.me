/**
 * The one photo viewer: gallery grids, carousels and standalone prose images
 * all open it through `openLightbox(items, index, trigger)`.
 *
 * The overlay markup is server-rendered into a `<template>` by
 * `PhotoViewer.astro` (localised labels included) and cloned into `<body>`
 * while the viewer is open or closing. PhotoSwipe and its stylesheet arrive
 * through the shared lazy import in `photo-loading.ts`, never with the page.
 *
 * Ownership: the modal stack (`modal-stack.ts`) owns Escape, focus
 * containment, focus return, page `inert` and the scroll lock, so PhotoSwipe
 * runs with `trapFocus`, `returnFocus` and `escKey` off. Leaving the page
 * tears the viewer down without animation, so a page restored from the
 * back/forward cache does not come back mid-zoom.
 *
 * States:
 * - opening: overlay present with the loading layer (`image-loading`) until
 *   PhotoSwipe has initialised; a failed import or initialisation shows
 *   "Open original" + Close on a background (`.has-error`) and a retry is a
 *   fresh open;
 * - open: `.pswp[data-ready]` after the opening animation;
 * - closing: `.is-closing` (no pointer events) and `aria-hidden` until
 *   PhotoSwipe is destroyed — a close requested while opening waits for the
 *   opening animation, because PhotoSwipe ignores `close()` until then;
 * - re-opening waits for the previous instance to finish closing.
 */
import type PhotoSwipe from 'photoswipe'
// `?raw`: the CSP allows the injected `<style>` by the hash of the file's
// text (astro.config.ts); `?inline` would minify it into unknown text.
import viewerCss from '../styles/photo-viewer.css?raw'
import { closeModal, openModal } from './modal-stack'
import { loadPhotoViewer } from './photo-loading'

export interface LightboxItem {
  url: string
  thumbnailUrl?: string
  width: number
  height: number
  alt?: string
  title?: string
  name?: string
  classes?: string
}

const MODAL_ID = 'lightbox'
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

let items: LightboxItem[] = []
let index = 0
let trigger: HTMLElement | null = null
let open = false
let closing = false
let ready = false
let loadFailed = false
let overlay: HTMLElement | null = null
let gallery: PhotoSwipe | undefined
/** Bumped on every open/close; an async step whose token is stale gives up. */
let generation = 0
/** Cancels the current open run and its loading gate. */
let cleanupRun: (() => void) | undefined
const requestedClosures = new WeakSet<PhotoSwipe>()

export function isLightboxOpen() {
  return open
}

export function openLightbox(
  nextItems: LightboxItem[],
  initialIndex = 0,
  triggerEl: HTMLElement | null = null,
) {
  if (!nextItems.length) return
  items = nextItems
  index = Math.max(0, Math.min(initialIndex, nextItems.length - 1))
  trigger = triggerEl
  if (open) {
    if (gallery && gallery.currIndex !== index) gallery.goTo(index)
    render()
    return
  }
  setOpen(true)
}

export function closeLightbox() {
  if (!open) return
  setOpen(false)
}

function setPhotoIndex(next: number) {
  if (next >= 0 && next < items.length) index = next
  render()
}

function setOpen(value: boolean) {
  open = value
  const token = ++generation
  cleanupRun?.()
  cleanupRun = undefined
  if (value) {
    render()
    openModal(MODAL_ID, { element: overlay, trigger, onClose: closeLightbox })
    void runOpen(token)
  } else {
    closeModal(MODAL_ID)
    void runClose()
  }
}

function labels() {
  const data =
    document.querySelector<HTMLTemplateElement>('template[data-photo-viewer]')?.dataset ?? {}
  return {
    close: data.labelClose ?? 'Close',
    zoom: data.labelZoom ?? 'Zoom image',
    previous: data.labelPrevious ?? 'Previous photo',
    next: data.labelNext ?? 'Next photo',
    error: data.labelError ?? 'The image could not be loaded.',
  }
}

/**
 * photo-viewer.css travels with this chunk instead of being linked from every
 * page: Astro links the CSS of anything a page script can reach, dynamic
 * imports included, so a plain `import` would put it back on every page. It
 * is in the module already, so it is in the document — synchronously — before
 * the overlay it styles; the loading state never paints unstyled. Appended
 * after the page's stylesheets: the layer order they declare is already set
 * (src/styles/layers.css), and its rules are all in `components`.
 */
function ensureViewerStyles() {
  if (document.head.querySelector('style[data-photo-viewer-styles]')) return
  const style = document.createElement('style')
  style.dataset.photoViewerStyles = ''
  style.textContent = viewerCss
  document.head.append(style)
}

function createOverlay() {
  const template = document.querySelector<HTMLTemplateElement>('template[data-photo-viewer]')
  const element = template?.content.firstElementChild?.cloneNode(true)
  if (!(element instanceof HTMLElement)) throw new TypeError('photo viewer template is missing')
  ensureViewerStyles()
  element.addEventListener('click', (event) => {
    if ((event.target as Element).closest('[data-photo-viewer-close]')) closeLightbox()
  })
  document.body.append(element)
  return element
}

/** Brings the cloned overlay in line with the module state; removes it once fully closed. */
function render() {
  if (!open && !closing) {
    overlay?.remove()
    overlay = null
    return
  }
  overlay ??= createOverlay()
  overlay.classList.toggle('is-closing', !open)
  if (open) overlay.removeAttribute('aria-hidden')
  else overlay.setAttribute('aria-hidden', 'true')
  overlay.dataset.photoIndex = String(index)
  const position = overlay.querySelector('.photo-lightbox-position')
  const text = `${index + 1} / ${items.length}`
  if (position && position.textContent !== text) position.textContent = text
  const loading = overlay.querySelector<HTMLElement>('.photo-lightbox-loading')
  if (loading) {
    loading.hidden = ready || !open
    loading.classList.toggle('has-error', loadFailed)
    const status = loading.querySelector<HTMLElement>('[data-photo-viewer-status]')
    const original = loading.querySelector<HTMLAnchorElement>('[data-photo-viewer-original]')
    if (status) status.hidden = loadFailed
    if (original) {
      original.hidden = !loadFailed
      const url = items[index]?.url
      if (url) original.href = url
      else original.removeAttribute('href')
    }
  }
}

function finishClosing(viewer: PhotoSwipe) {
  return new Promise<void>((resolve) => {
    viewer.on('destroy', () => resolve())
    if (viewer.isDestroying) return
    requestedClosures.add(viewer)
    // PhotoSwipe ignores close requests until its opening transition finishes.
    if (viewer.opener.isOpening) viewer.on('openingAnimationEnd', () => viewer.close())
    else viewer.close()
  })
}

async function runClose() {
  if (gallery) {
    closing = true
    render()
    const viewer = gallery
    await finishClosing(viewer)
    if (gallery === viewer) gallery = undefined
    if (!open) closing = false
  }
  render()
}

async function runOpen(token: number) {
  let cancelled = false
  let initializationFailed = false
  let disposeLoading: (() => void) | undefined
  cleanupRun = () => {
    cancelled = true
    disposeLoading?.()
  }
  if (gallery) {
    await finishClosing(gallery)
    if (cancelled || token !== generation) return
  }
  closing = false
  loadFailed = false
  ready = false
  render()
  try {
    // Keep the gesture engine out of every page bundle.
    // Thumb bounds and the loading gate travel with PhotoSwipe (see
    // photo-viewer-engine.ts): only the shell below is in the page bundle.
    const {
      default: Viewer,
      ensureStyles,
      configurePhotoLoading,
      getPhotoThumbBounds,
    } = await loadPhotoViewer()
    if (cancelled || token !== generation || !overlay) return
    ensureStyles()
    const viewerItems = items
    const viewerTrigger = trigger
    const text = labels()
    const reduce = reducedMotion.matches
    const viewer = new Viewer({
      appendToEl: overlay,
      dataSource: viewerItems.map((item) => ({
        src: item.url,
        msrc: item.thumbnailUrl || item.url,
        width: item.width,
        height: item.height,
        alt: item.alt || '',
      })),
      index,
      loop: false,
      bgOpacity: 0.94,
      counter: false,
      showHideAnimationType: 'zoom',
      showAnimationDuration: reduce ? 0 : 300,
      hideAnimationDuration: reduce ? 0 : 300,
      zoomAnimationDuration: reduce ? 0 : 200,
      easing: 'cubic-bezier(0.25, 1, 0.5, 1)',
      // Fit the composition to the viewport; controls overlay rather than
      // reserving space around the image. Portraits can use the full height.
      padding: { top: 0, bottom: 0, left: 0, right: 0 },
      allowPanToNext: true,
      closeOnVerticalDrag: true,
      pinchToClose: true,
      secondaryZoomLevel: (levels) => levels.fit * 2.2,
      maxZoomLevel: (levels) => Math.max(1, levels.fit * 3.5),
      preload: [1, 1],
      // One shared owner for focus, Escape, scroll position and isolation.
      trapFocus: false,
      returnFocus: false,
      escKey: false,
      imageClickAction: 'zoom',
      tapAction: false,
      doubleTapAction: 'zoom',
      bgClickAction: 'close',
      closeTitle: text.close,
      zoomTitle: text.zoom,
      arrowPrevTitle: text.previous,
      arrowNextTitle: text.next,
      errorMsg: text.error,
      closeSVG: '<span class="photo-viewer-icon i-lucide-x" aria-hidden="true"></span>',
      arrowPrevSVG:
        '<span class="photo-viewer-icon i-lucide-chevron-left" aria-hidden="true"></span>',
      arrowNextSVG:
        '<span class="photo-viewer-icon i-lucide-chevron-right" aria-hidden="true"></span>',
      zoomSVG:
        '<span class="photo-viewer-icon photo-viewer-zoom-in i-lucide-zoom-in" aria-hidden="true"></span><span class="photo-viewer-icon photo-viewer-zoom-out i-lucide-zoom-out" aria-hidden="true"></span>',
    })
    gallery = viewer
    disposeLoading = configurePhotoLoading(viewer)
    viewer.addFilter('thumbBounds', (bounds, _item, i) => {
      const item = viewerItems[i]
      // PhotoSwipe accepts undefined here and falls back to a fade, although
      // its filter's return type only declares Bounds.
      return (
        item
          ? getPhotoThumbBounds(viewerTrigger, i, item, viewer.isDestroying ? 0.85 : undefined)
          : undefined
      ) as NonNullable<typeof bounds>
    })
    // Use cached thumbnails for incoming slides, not only the initial slide.
    viewer.addFilter('placeholderSrc', (_, content) => {
      const item = viewerItems[content.index]
      return item?.thumbnailUrl || item?.url || false
    })
    viewer.on('contentAppend', ({ content }) => {
      const classes = viewerItems[content.index]?.classes?.split(/\s+/).filter(Boolean) ?? []
      content.element?.classList.add(...classes)
      content.placeholder?.element?.classList.add(...classes)
    })
    viewer.on('loadComplete', ({ content, isError }) => {
      if (!isError) content.element?.classList.add('photo-viewer-loaded')
    })
    viewer.on('change', () => setPhotoIndex(viewer.currIndex))
    viewer.on('openingAnimationEnd', () => viewer.element?.setAttribute('data-ready', 'true'))
    viewer.on('close', () => {
      const item = viewerItems[viewer.currIndex]
      const canReturn = item && getPhotoThumbBounds(viewerTrigger, viewer.currIndex, item, 0.85)
      viewer.options.hideAnimationDuration = reducedMotion.matches ? 0 : canReturn ? 300 : 200
      if (!initializationFailed && !requestedClosures.has(viewer)) closeLightbox()
    })
    viewer.on('destroy', () => {
      if (gallery === viewer) gallery = undefined
    })
    viewer.init()
    // The overlay is the named dialog; PhotoSwipe supplies its carousel.
    viewer.element?.setAttribute('role', 'group')
    ready = true
    render()
  } catch (error) {
    initializationFailed = true
    disposeLoading?.()
    gallery?.destroy()
    gallery?.element?.remove()
    gallery = undefined
    if (!cancelled) {
      loadFailed = true
      render()
      console.error('Unable to open image viewer', error)
    }
  }
}

// Live: a preference change applies to the open viewer's remaining animations.
reducedMotion.addEventListener('change', (event) => {
  if (gallery) {
    gallery.options.hideAnimationDuration = event.matches ? 0 : 300
    gallery.options.zoomAnimationDuration = event.matches ? 0 : 200
  }
})

// Leaving the page closes the viewer at once: there is nothing to animate
// back to, and a restored page must not resume a closing animation.
window.addEventListener('pagehide', () => {
  generation++
  cleanupRun?.()
  cleanupRun = undefined
  const viewer = gallery
  open = false
  closing = false
  gallery = undefined
  if (viewer) {
    requestedClosures.add(viewer)
    viewer.destroy()
  }
  closeModal(MODAL_ID)
  render()
})
