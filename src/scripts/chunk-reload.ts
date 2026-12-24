/**
 * Chunk-load recovery after a deploy.
 *
 * A long-lived tab still holds the previous build's hashed URLs; the first
 * lazy import after a deploy (art engines, the photo viewer, `three`) then
 * 404s. Vite announces that as a cancelable `vite:preloadError` on `window`.
 * Reload once to pick up the new HTML and its new chunk names — but only
 * once, so a genuinely missing chunk cannot cause a reload loop.
 *
 * The guard is cleared by the next page load that is not a reload; the retry
 * itself is a reload, so it keeps the guard set.
 */
const RETRY_KEY = 'vite-preload-retry'

function storage(): Storage | undefined {
  try {
    return window.sessionStorage
  } catch {
    // Storage blocked (privacy mode, sandboxed iframe): no guard, no reload.
    return undefined
  }
}

window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault()
  const store = storage()
  if (!store || store.getItem(RETRY_KEY)) return
  store.setItem(RETRY_KEY, 'true')
  window.location.reload()
})

// Not `navigation`: that is the Navigation API's global in TypeScript 6's DOM lib.
const pageLoad = performance.getEntriesByType('navigation')[0] as
  PerformanceNavigationTiming | undefined
if (pageLoad && pageLoad.type !== 'reload') storage()?.removeItem(RETRY_KEY)
