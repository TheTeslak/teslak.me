import { LOCALE_COOKIE_NAME } from './config.ts'
import { negotiateLocale } from './negotiation.ts'

export const localeRedirects = new Map<string, string>([
  ['/', ''],
  ['/index.html', ''],
  ...[
    ['/articles', '/articles'],
    ['/blog', '/articles'],
    ['/colophon', '/colophon'],
    ['/finds', '/finds'],
    ['/finds/nobel-prize', '/finds/nobel-prize'],
    ['/notes', '/notes'],
    ['/now', '/now'],
    ['/photos', '/photos'],
    ['/posts', '/articles'],
    ['/projects', '/projects'],
    ['/who-is-teslak', '/who-is-teslak'],
  ].flatMap(([source, target]): [string, string][] => [
    [source, target],
    [`${source}/`, target],
  ]),
])

const localeCookieRE = new RegExp(`(?:^|;\\s*)${LOCALE_COOKIE_NAME}=([^;]*)`)

function readLocaleCookie(request: Request) {
  const cookie = request.headers.get('Cookie')?.match(localeCookieRE)?.[1]
  if (!cookie)
    return

  try {
    return decodeURIComponent(cookie)
  }
  catch {
    return undefined
  }
}

export function redirectToLocale(request: Request): Response | undefined {
  if (request.method !== 'GET' && request.method !== 'HEAD')
    return

  const url = new URL(request.url)
  const suffix = localeRedirects.get(url.pathname)
  if (suffix === undefined)
    return

  const locale = negotiateLocale(readLocaleCookie(request), request.headers.get('Accept-Language'))
  url.pathname = `/${locale}${suffix}`
  return new Response(null, {
    status: 307,
    headers: {
      'Location': url.toString(),
      'Cache-Control': 'private, no-store',
      'Vary': 'Accept-Language, Cookie',
    },
  })
}
