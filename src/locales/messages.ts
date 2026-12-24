/**
 * UI strings: one Fluent file per locale (`src/locales/<locale>.ftl`),
 * formatted at build time. Every page is rendered on the server, so Fluent
 * never reaches the browser; scripts get their strings from `data-` attributes.
 *
 * Plain Node (relative imports, `node:fs`) so the Markdown plugins and the
 * Node scripts translate too. The files are read from the project root, which
 * is the working directory of `astro`, the scripts and the tests alike.
 */
import type { SupportedLocale } from './config.ts'
import type { MessageKey } from './message-keys.ts'
import { readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import process from 'node:process'
import { FluentBundle, FluentResource } from '@fluent/bundle'
import { getMessageFallbackOrder, localeConfig } from './config.ts'

export type { MessageKey }
export type MessageVars = Record<string, string | number>

export const ftlPath = (locale: SupportedLocale) =>
  resolve(process.cwd(), 'src/locales', `${locale}.ftl`)

const bundles = new Map<SupportedLocale, { bundle: FluentBundle; mtime: number }>()

/** The locale's bundle, parsed again only when its file changed (`astro dev`). */
export function bundleFor(locale: SupportedLocale): FluentBundle {
  const mtime = statSync(ftlPath(locale)).mtimeMs
  const cached = bundles.get(locale)
  if (cached?.mtime === mtime) return cached.bundle
  // No bidi isolation marks around placeables: the strings land in
  // attributes, titles and feeds, where an invisible U+2068 is a bug.
  const bundle = new FluentBundle(localeConfig[locale].languageTag, { useIsolating: false })
  const errors = bundle.addResource(new FluentResource(readFileSync(ftlPath(locale), 'utf8')))
  if (errors.length) throw new Error(`[i18n] ${locale}.ftl: ${errors.join('; ')}`)
  bundles.set(locale, { bundle, mtime })
  return bundle
}

/**
 * Formats `key` in the first locale of the fallback order that has it. A
 * formatting error (a variable the call did not pass) fails the build rather
 * than putting `{$name}` on a page.
 */
export function translate(locale: SupportedLocale, key: MessageKey, vars?: MessageVars): string {
  for (const candidate of getMessageFallbackOrder(locale)) {
    const bundle = bundleFor(candidate)
    const message = bundle.getMessage(key)
    if (!message?.value) continue
    const errors: Error[] = []
    const text = bundle.formatPattern(message.value, vars, errors)
    if (errors.length)
      throw new Error(`[i18n] ${candidate}/${key}: ${errors.map((e) => e.message).join('; ')}`)
    return text
  }
  throw new Error(`[i18n] no locale in ${locale}'s fallback order has "${key}"`)
}
