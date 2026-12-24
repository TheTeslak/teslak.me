/**
 * The Cloudflare worker (`worker/index.ts`): redirects and link previews for
 * addresses without a locale (src/locales/redirects.ts) and pass-through for everything
 * else. Runs under plain Node (`pnpm test`); no workerd needed because the
 * worker only uses web standard `Request`/`Response`.
 */
import type { Env } from '../../worker/index.ts'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { supportedLocales } from '../../src/locales/config.ts'
import worker from '../../worker/index.ts'

const PAGES = ['articles', 'finds', 'finds/nobel-prize', 'no-single-language', 'photos']
const FILES = new Set([
  '/feed.xml',
  ...supportedLocales.map((locale) => `/${locale}`),
  ...supportedLocales.flatMap((locale) => PAGES.map((page) => `/${locale}/${page}`)),
])
const VARY = 'Accept-Language, Cookie, User-Agent'
const OG = '<meta property="og:image" content="https://teslak.me/og.jpg">'

/** The assets binding over a small site; a miss names the 404 page it picked. */
function makeEnv() {
  const seen: string[] = []
  const env: Env = {
    ASSETS: {
      fetch: async (request) => {
        const { pathname, search } = new URL(typeof request === 'string' ? request : request.url)
        seen.push(pathname + search)
        if (pathname === '/rss')
          return new Response(null, { status: 301, headers: { Location: '/feed.xml' } })
        if (!FILES.has(pathname)) return new Response(`404 of ${pathname}`, { status: 404 })
        const head = typeof request !== 'string' && request.method === 'HEAD'
        return new Response(head ? null : OG, { headers: { 'Content-Type': 'text/html' } })
      },
    },
  }
  return { env, seen }
}

function get(path: string, headers: Record<string, string> = {}, method = 'GET') {
  return new Request(`https://teslak.me${path}`, { headers, method })
}

// A locale missing here still works, but every page view of it pays for the worker.
test('wrangler.jsonc skips locales and photo files but routes the gallery to the worker', () => {
  const text = readFileSync('wrangler.jsonc', 'utf8')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/,(\s*[\]}])/g, '$1')
  const routed: string[] = JSON.parse(text).assets.run_worker_first
  assert.ok(routed.includes('/*'))
  assert.ok(!routed.includes('!/photos/*'))
  assert.ok(routed.includes('!/photos/*.avif'))
  for (const locale of supportedLocales)
    for (const rule of [`!/${locale}`, `!/${locale}/*`]) assert.ok(routed.includes(rule), rule)
})

for (const path of ['/', '/index.html']) {
  test(`${path} answers 307 with private, per-visitor caching`, async () => {
    const { env, seen } = makeEnv()
    const res = await worker.fetch(get(path, { 'Accept-Language': 'de-DE,de;q=0.9,en;q=0.8' }), env)
    assert.equal(res.status, 307)
    assert.equal(res.headers.get('Location'), 'https://teslak.me/de')
    assert.equal(res.headers.get('Cache-Control'), 'private, no-store')
    assert.equal(res.headers.get('Vary'), VARY)
    assert.deepEqual(seen, [], 'an alias never reaches the assets')
  })
}

for (const [agent, path, assets] of [
  ['TelegramBot (like TwitterBot)', '/?ref=chat', ['/en?ref=chat']],
  ['Twitterbot/1.0', '/index.html', ['/en']],
  ['facebookexternalhit/1.1', '/blog', ['/en/articles']],
  ['LinkedInBot/1.0', '/posts/', ['/en/articles']],
  ['WhatsApp/2.0', '/photos/', ['/photos/', '/en/photos']],
  ['SkypeUriPreview', '/articles', ['/articles', '/en/articles']],
  ['Discordbot/2.0', '/no-single-language', ['/no-single-language', '/en/no-single-language']],
  [
    'Slackbot-LinkExpanding 1.0',
    '/finds/nobel-prize',
    ['/finds/nobel-prize', '/en/finds/nobel-prize'],
  ],
] as const) {
  test(`${agent} gets default-locale HTML directly at ${path}`, async () => {
    const { env, seen } = makeEnv()
    const res = await worker.fetch(
      get(path, { 'User-Agent': agent, 'Accept-Language': 'de', Cookie: 'site-locale=ru' }),
      env,
    )
    assert.deepEqual(seen, assets)
    assert.equal(res.status, 200)
    assert.equal(res.headers.get('Location'), null)
    assert.equal(res.headers.get('Content-Type'), 'text/html')
    assert.equal(res.headers.get('Cache-Control'), 'private, no-store')
    assert.equal(res.headers.get('Vary'), VARY)
    assert.equal(await res.text(), OG)
  })
}

test('a preview HEAD stays a HEAD and an unknown page stays missing', async () => {
  const { env } = makeEnv()
  const headers = { 'User-Agent': 'TelegramBot' }
  const head = await worker.fetch(get('/', headers, 'HEAD'), env)
  assert.equal(head.status, 200)
  assert.equal(head.body, null)
  const missing = await worker.fetch(get('/missing', headers), env)
  assert.equal(missing.status, 404)
  assert.equal(await missing.text(), '404 of /en/missing')
})

test('search crawlers still follow the normal language redirect', async () => {
  const { env } = makeEnv()
  const res = await worker.fetch(
    get('/', { 'User-Agent': 'Googlebot', 'Accept-Language': 'ru' }),
    env,
  )
  assert.equal(res.status, 307)
  assert.equal(res.headers.get('Location'), 'https://teslak.me/ru')
})

test('the site-locale cookie outranks Accept-Language', async () => {
  const { env } = makeEnv()
  const res = await worker.fetch(
    get('/', { 'Accept-Language': 'de', Cookie: 'theme=dark; site-locale=pt; other=1' }),
    env,
  )
  assert.equal(res.headers.get('Location'), 'https://teslak.me/pt')
})

test('an unsupported cookie falls back to Accept-Language', async () => {
  const { env } = makeEnv()
  const res = await worker.fetch(
    get('/', { 'Accept-Language': 'fr-CA', Cookie: 'site-locale=xx' }),
    env,
  )
  assert.equal(res.headers.get('Location'), 'https://teslak.me/fr')
})

test('a malformed cookie is not a 500', async () => {
  const { env } = makeEnv()
  const res = await worker.fetch(
    get('/', { 'Accept-Language': 'ru', Cookie: 'site-locale=%E0%A4%A' }),
    env,
  )
  assert.equal(res.status, 307)
  assert.equal(res.headers.get('Location'), 'https://teslak.me/ru')
})

test('no hints at all lands on the default locale and keeps the query', async () => {
  const { env } = makeEnv()
  const res = await worker.fetch(get('/?utm_source=x'), env)
  assert.equal(res.headers.get('Location'), 'https://teslak.me/en?utm_source=x')
})

for (const [path, headers, method, location] of [
  ['/articles', { 'Accept-Language': 'ru-RU' }, 'GET', 'https://teslak.me/ru/articles'],
  ['/photos/', { 'Accept-Language': 'ru' }, 'GET', 'https://teslak.me/ru/photos'],
  ['/blog/', {}, 'HEAD', 'https://teslak.me/en/articles'],
  ['/posts', { Cookie: 'site-locale=es' }, 'GET', 'https://teslak.me/es/articles'],
  [
    '/finds/?ref=test&ref=again',
    { Cookie: 'site-locale=de', 'Accept-Language': 'ru' },
    'GET',
    'https://teslak.me/de/finds?ref=test&ref=again',
  ],
  [
    '/finds/nobel-prize',
    { Cookie: 'site-locale=%', 'Accept-Language': 'ru-RU' },
    'GET',
    'https://teslak.me/ru/finds/nobel-prize',
  ],
  [
    '/no-single-language/',
    { 'Accept-Language': 'pt-BR' },
    'GET',
    'https://teslak.me/pt/no-single-language',
  ],
] as const) {
  test(`${method} ${path} goes to ${location}`, async () => {
    const { env } = makeEnv()
    const res = await worker.fetch(get(path, headers, method), env)
    assert.equal(res.status, 307)
    assert.equal(res.headers.get('Location'), location)
    assert.equal(res.headers.get('Cache-Control'), 'private, no-store')
    assert.equal(res.headers.get('Vary'), VARY)
  })
}

test('an unknown address without a locale gets the 404 of the visitor’s language', async () => {
  const { env } = makeEnv()
  const res = await worker.fetch(get('/missing', { 'Accept-Language': 'de' }), env)
  assert.equal(res.status, 404)
  assert.equal(await res.text(), '404 of /de/missing')
  assert.equal(res.headers.get('Cache-Control'), 'private, no-store')
  assert.equal(res.headers.get('Vary'), VARY)
})

for (const [path, method, status] of [
  ['/en/articles', 'GET', 200],
  ['/ru/missing', 'GET', 404],
  ['/feed.xml', 'GET', 200],
  ['/rss', 'GET', 301],
  ['/finds', 'POST', 404],
] as const) {
  test(`${method} ${path} is the assets' answer, untouched`, async () => {
    for (const agent of ['Mozilla/5.0', 'Discordbot']) {
      const { env, seen } = makeEnv()
      const res = await worker.fetch(
        get(path, { 'User-Agent': agent, 'Accept-Language': 'de' }, method),
        env,
      )
      assert.equal(res.status, status)
      assert.equal(res.headers.get('Vary'), null)
      assert.deepEqual(seen, [path])
    }
  })
}
