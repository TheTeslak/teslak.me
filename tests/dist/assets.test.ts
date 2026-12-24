/** Static JS budget, lazy loading of the heavy libraries, and self-hosted fonts. */
import assert from 'node:assert/strict'
import { statSync } from 'node:fs'
import { test } from 'node:test'
import {
  attr,
  builtCss,
  distPath,
  files,
  htmlPages,
  page,
  read,
  selectAll,
  violations,
} from './load.ts'

/**
 * Ceiling for one page's static module closure. Today's heaviest page is
 * ~38 KB; this leaves room to grow, but not for a rendering library or the
 * `ClientRouter`. Raise it deliberately, in a commit that says why.
 */
const PER_PAGE_JS_BUDGET = 48 * 1024

/** Recognise heavy libraries when their markers survive minification. */
const LAZY_LIBRARIES = { 'Three.js': 'THREE.', PhotoSwipe: 'pswp__' }

const chunks = files('_astro/*.js')

/** Rollup emits relative specifiers between chunks in the same directory. */
const staticImportsOf = (chunk: string) =>
  [...read(chunk).matchAll(/(?:from|import)\s*["'](\.\/[^"']+\.js)["']/g)].map(
    (match) => `_astro/${match[1].slice(2)}`,
  )

function staticClosure(name: string) {
  const seen = new Set<string>()
  const queue = selectAll('script[type="module"][src^="/_astro/"]', page(name)).map((node) =>
    attr(node, 'src')!.slice(1),
  )
  while (queue.length) {
    const chunk = queue.pop()!
    if (seen.has(chunk)) continue
    seen.add(chunk)
    queue.push(...staticImportsOf(chunk))
  }
  return seen
}

const closures = new Map(htmlPages.map((name) => [name, staticClosure(name)]))

test(`every page's static module closure is within ${PER_PAGE_JS_BUDGET} bytes`, () => {
  const v = violations()
  for (const [name, closure] of closures) {
    const bytes = [...closure].reduce((sum, chunk) => sum + statSync(distPath(chunk)).size, 0)
    v.check(bytes <= PER_PAGE_JS_BUDGET, `${name}: ${bytes} bytes of module scripts`)
  }
  v.assertNone()
})

test('browser chunks contain no server-only imports', () => {
  const v = violations()
  for (const chunk of chunks) {
    const text = read(chunk)
    for (const marker of ['FluentBundle', 'FluentResource'])
      v.check(!text.includes(marker), `${chunk} contains "${marker}"`)
    v.check(!/from\s*["']node:/.test(text), `${chunk} imports a node: module`)
  }
  v.assertNone()
})

test('no static page bundle contains known Three.js or PhotoSwipe markers', () => {
  const v = violations()
  const reachable = new Set([...closures.values()].flatMap((closure) => [...closure]))
  for (const chunk of reachable) {
    const text = read(chunk)
    for (const [library, marker] of Object.entries(LAZY_LIBRARIES))
      v.check(!text.includes(marker), `${chunk}: ${library} is statically reachable`)
  }
  v.assertNone()
})

test('no font CDN', () => {
  const cdn = /fonts\.(?:googleapis|gstatic)\.com/
  assert.doesNotMatch(builtCss(), cdn)
  for (const name of htmlPages) assert.doesNotMatch(read(name), cdn, name)
})
