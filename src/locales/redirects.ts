/**
 * Neutral addresses — those without a locale (`/`, `/articles`, an article's
 * slug) — and the copy of each in the visitor's locale. The worker
 * (`worker/index.ts`) checks that the copy exists, so no page is listed here.
 */
import { LOCALE_COOKIE_NAME, localeSegmentPattern } from './config.ts'
import { negotiateLocale } from './negotiation.ts'

/**
 * Neutral paths whose page has another name → the suffix after `/{locale}`.
 * `/` is here because the build emits a file for it (`src/pages/index.astro`,
 * the no-worker fallback), which would be served instead of the redirect.
 */
export const localeAliases: ReadonlyMap<string, string> = new Map([
  ['/', ''],
  ['/index.html', ''],
  ['/blog', '/articles'],
  ['/posts', '/articles'],
])

const localisedRE = new RegExp(`^/(?:${localeSegmentPattern})(?:/|$)`)
const localeCookieRE = new RegExp(`(?:^|;\\s*)${LOCALE_COOKIE_NAME}=([^;]*)`)

function readLocaleCookie(request: Request) {
  const cookie = request.headers.get('Cookie')?.match(localeCookieRE)?.[1]
  if (!cookie) return
  try {
    return decodeURIComponent(cookie)
  } catch {
    // A malformed cookie is not a reason to answer 500; the header decides.
    return undefined
  }
}

/**
 * The same address in the visitor's locale, query kept, or `undefined` when
 * the request already names a locale or is not a page view.
 */
export function neutralTarget(request: Request): { url: URL; isAlias: boolean } | undefined {
  if (request.method !== 'GET' && request.method !== 'HEAD') return
  const url = new URL(request.url)
  if (localisedRE.test(url.pathname)) return
  const path = url.pathname.replace(/\/+$/, '') || '/'
  const alias = localeAliases.get(path)
  const locale = negotiateLocale(readLocaleCookie(request), request.headers.get('Accept-Language'))
  url.pathname = `/${locale}${alias ?? path}`
  return { url, isAlias: alias !== undefined }
}
