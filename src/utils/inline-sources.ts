/**
 * Every inline `<script>` and `<style>` text the site emits, as constants.
 *
 * The Content-Security-Policy (`security.csp` in astro.config.ts) allows an
 * inline block only by the hash of its exact text. Astro hashes the scripts
 * and styles it bundles, but not `is:inline` scripts and not elements a
 * script creates at runtime, so their text lives here: the component renders
 * it with `set:html`, and the config hashes the very same string. Edit the
 * text here and the hash follows; edit it anywhere else and the browser
 * refuses to run it.
 *
 * Imported by browser code (`theme.ts`), so: strings only, no Node APIs.
 */

/**
 * Decide before paint, even if the browser skips the cross-document transition.
 * Keep the storage key and modes in sync with src/scripts/theme.ts.
 */
export const PAGE_BOOTSTRAP = `;(function () {
  const nav = performance.getEntriesByType('navigation')[0]
  if (nav?.type !== 'reload' && (nav?.type === 'back_forward' || document.referrer.startsWith(location.origin + '/')))
    document.documentElement.setAttribute('data-internal-navigation', '')

  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
  let setting = 'auto'
  try {
    const stored = localStorage.getItem('vueuse-color-scheme')
    if (stored === 'light' || stored === 'dark' || stored === 'auto') setting = stored
    else if (stored !== null) localStorage.removeItem('vueuse-color-scheme')
  } catch {}
  if (setting === 'dark' || (prefersDark && setting === 'auto'))
    document.documentElement.classList.toggle('dark', true)
})()`

/**
 * Applied for one style recalculation while the theme class flips, so
 * component colour transitions do not lag behind the theme. `theme.ts` inserts
 * it as a `<style>` element.
 */
export const DISABLE_TRANSITIONS_CSS =
  '*,*::before,*::after{-webkit-transition:none!important;-moz-transition:none!important;-o-transition:none!important;-ms-transition:none!important;transition:none!important}'

/**
 * The neutral entry route's (`src/pages/index.astro`) no-Worker fallback:
 * cookie, then browser languages, then the default locale. The query and hash
 * survive the redirect.
 */
export function localeRedirectScript(
  locales: readonly string[],
  defaultLocale: string,
  cookieName: string,
) {
  // Inlined into a regular expression literal below.
  if (!/^[\w-]+$/.test(cookieName)) throw new Error(`unexpected cookie name: ${cookieName}`)
  return `;(() => {
  const supported = ${JSON.stringify(locales)}
  const defaultLocale = ${JSON.stringify(defaultLocale)}
  const go = (locale) =>
    window.location.replace(\`/\${locale}\${window.location.search}\${window.location.hash}\`)
  try {
    const cookieMatch = document.cookie.match(/(?:^|;\\s*)${cookieName}=([^;]*)/)
    if (cookieMatch && supported.includes(cookieMatch[1])) return go(cookieMatch[1])
    const languages = navigator.languages || [navigator.language]
    for (const lang of languages) {
      const short = (lang || '').toLowerCase().split('-')[0]
      if (supported.includes(short)) return go(short)
    }
    go(defaultLocale)
  } catch {
    go(defaultLocale)
  }
})()`
}

/**
 * The `<style>` text photo-viewer-engine.ts injects for PhotoSwipe: its
 * stylesheet in the `reset` cascade layer (src/styles/layers.css). Shared so
 * astro.config.ts hashes exactly what the browser will see.
 */
export function photoswipeStyleText(css: string) {
  return `@layer reset{${css}}`
}
