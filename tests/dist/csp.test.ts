/**
 * Content-Security-Policy over the built site (`security.csp` in
 * astro.config.ts).
 *
 * Every page carries Astro's policy `<meta>`, and every inline block on it is
 * one the policy actually allows: an executable inline `<script>` is either
 * one of the two hand-written ones (src/utils/inline-sources.ts) or one Astro
 * inlined itself, and in every case its hash is in `script-src`. JSON-LD is
 * data, not script, and is the only other inline `<script>`. Inline `<style>`
 * elements must be hashed in `style-src-elem`; event-handler attributes would be
 * blocked outright, so there are none.
 */
import type { Element } from 'hast'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { describe, test } from 'node:test'
import { defaultLocale, LOCALE_COOKIE_NAME, supportedLocales } from '../../src/locales/config.ts'
import { localeRedirectScript, THEME_BOOTSTRAP } from '../../src/utils/inline-sources.ts'
import { attr, htmlPages, page, read, selectAll, toString, violations } from './load.ts'

const sha256 = (text: string) => `'sha256-${createHash('sha256').update(text).digest('base64')}'`

/** The two classic inline scripts written by hand; everything else is Astro's. */
const HAND_WRITTEN = new Map([
  [THEME_BOOTSTRAP, 'theme bootstrap'],
  [localeRedirectScript(supportedLocales, defaultLocale, LOCALE_COOKIE_NAME), 'locale redirect'],
])

/** `name → sources` of a policy string. */
function parsePolicy(content: string) {
  const directives = new Map<string, string[]>()
  for (const part of content.split(';')) {
    const [name, ...sources] = part.trim().split(/\s+/)
    if (name) directives.set(name.toLowerCase(), sources)
  }
  return directives
}

function policyOf(path: string) {
  const metas = selectAll('meta', page(path)).filter(
    (node) => attr(node, 'http-equiv')?.toLowerCase() === 'content-security-policy',
  )
  return { count: metas.length, policy: parsePolicy(attr(metas[0], 'content') ?? '') }
}

describe('content security policy', () => {
  test('every page carries exactly one CSP meta with the agreed directives', () => {
    const v = violations()
    for (const path of htmlPages) {
      const { count, policy } = policyOf(path)
      v.check(count === 1, `${path}: ${count} CSP <meta> elements`)
      if (count !== 1) continue
      const expect = (name: string, ...sources: string[]) => {
        const actual = policy.get(name)
        for (const source of sources)
          v.check(actual?.includes(source), `${path}: ${name} lacks ${source}`)
      }
      expect('default-src', "'self'")
      expect('script-src', "'self'", "'wasm-unsafe-eval'")
      expect('style-src-elem', "'self'")
      expect('style-src-attr', "'unsafe-inline'")
      expect('img-src', "'self'", 'data:')
      expect('font-src', "'self'")
      expect('connect-src', "'self'")
      expect('frame-src', 'https://www.youtube-nocookie.com')
      expect('object-src', "'none'")
      expect('base-uri', "'self'")
      // Hashes and nonces make browsers ignore 'unsafe-inline' in these two;
      // it must not be relied on (or creep in) there.
      for (const name of ['script-src', 'style-src-elem'])
        v.check(
          !policy.get(name)?.includes("'unsafe-inline'"),
          `${path}: ${name} has 'unsafe-inline'`,
        )
      v.check(
        !policy.get('script-src')?.includes("'unsafe-eval'"),
        `${path}: script-src allows eval`,
      )
    }
    v.assertNone()
  })

  test('no inline script other than the theme bootstrap, JSON-LD and hashed Astro scripts', () => {
    const v = violations()
    for (const path of htmlPages) {
      const scriptSrc = policyOf(path).policy.get('script-src') ?? []
      for (const script of selectAll('script', page(path))) {
        if (attr(script, 'src') !== undefined) continue
        const type = attr(script, 'type')?.toLowerCase()
        const text = toString(script)
        if (type === 'application/ld+json') {
          v.check(!/<\/script/i.test(text), `${path}: JSON-LD contains a closing script tag`)
          continue
        }
        const known = HAND_WRITTEN.get(text)
        if (!type || type === 'text/javascript') {
          v.check(known, `${path}: unexpected classic inline script: ${text.slice(0, 80)}`)
        } else if (type !== 'module') {
          v.add(`${path}: inline <script type="${type}">`)
          continue
        }
        v.check(
          scriptSrc.includes(sha256(text)),
          `${path}: inline ${known ?? type} script is not hashed in script-src`,
        )
      }
    }
    v.assertNone()
  })

  test('every inline <style> element is hashed in style-src-elem', () => {
    const v = violations()
    for (const path of htmlPages) {
      const styleSrc = policyOf(path).policy.get('style-src-elem') ?? []
      for (const style of selectAll('style', page(path)))
        v.check(
          styleSrc.includes(sha256(toString(style))),
          `${path}: inline <style> not hashed: ${toString(style).slice(0, 80)}`,
        )
    }
    v.assertNone()
  })

  test('no inline event-handler attributes', () => {
    const v = violations()
    for (const path of htmlPages) {
      const handlers = new Set<string>()
      const visit = (node: Element) => {
        for (const name of Object.keys(node.properties))
          if (/^on[A-Z]/.test(name)) handlers.add(`<${node.tagName} ${name.toLowerCase()}>`)
        for (const child of node.children) if (child.type === 'element') visit(child)
      }
      for (const child of page(path).children) if (child.type === 'element') visit(child)
      v.check(handlers.size === 0, `${path}: ${[...handlers].join(', ')}`)
    }
    v.assertNone()
  })

  test('_headers keeps the header-only protections', () => {
    const headers = read('_headers')
    assert.match(headers, /X-Frame-Options: DENY/)
    assert.match(headers, /Content-Security-Policy: frame-ancestors 'none'/)
    assert.match(headers, /Permissions-Policy: camera=\(\), microphone=\(\), geolocation=\(\)/)
  })
})
