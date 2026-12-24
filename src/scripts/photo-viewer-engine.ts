/**
 * The lazy half of the photo viewer, in one chunk that only
 * `loadPhotoViewer()` (photo-loading.ts) imports: PhotoSwipe, its stylesheet,
 * and the two helpers that are useless without it — the thumb-bounds
 * geometry and the loading gate for PhotoSwipe's own image requests. Nothing
 * may import this module statically — `tests/dist/assets.test.ts` fails the
 * build if any HTML page can reach it without a dynamic `import()`.
 *
 * The stylesheet is imported `?raw` and injected by `ensureStyles()`:
 * Astro links the CSS of every module a page script can reach — dynamic
 * imports included — so a plain `import 'photoswipe/style.css'` would put it
 * on every page. It is injected on the first open, into the `reset` cascade
 * layer (src/styles/layers.css) and *first* in `<head>`: every layer the site
 * authors outranks it, so the viewer's overrides (photo-viewer.css) win —
 * e.g. `.photo-lightbox-overlay .pswp__button--zoom { display: none }` against
 * PhotoSwipe's `.pswp--zoom-allowed .pswp__button--zoom { display: block }`
 * on phones. Within `reset` it still meets the Tailwind reset on specificity
 * and loses the ties (`.pswp img { max-width: none }` beats the reset's `img`; the reset's
 * `[type='button']` beats `.pswp__button`). Unlayered, it would beat them all.
 *
 * `?raw`, not `?inline`: the CSP allows this `<style>` by the hash of its
 * text (`photoswipeStyleText`, hashed in astro.config.ts from the package
 * file). `?inline` would minify it into text whose hash nothing knows.
 */
import css from 'photoswipe/style.css?raw'
import { photoswipeStyleText } from '../utils/inline-sources'

export function ensureStyles() {
  if (document.head.querySelector('style[data-photoswipe]')) return
  const style = document.createElement('style')
  style.dataset.photoswipe = ''
  style.textContent = photoswipeStyleText(css)
  document.head.prepend(style)
}

export { getPhotoThumbBounds } from './photo-thumb-bounds'
export { configurePhotoLoading } from './photo-viewer-loading'
export { default } from 'photoswipe'
