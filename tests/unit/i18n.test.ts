/**
 * The Fluent files (src/locales/<locale>.ftl): each parses whole, the six
 * define the same messages with the same variables, every message formats,
 * the generated `MessageKey` type is current, and no message is dead.
 */
import type { SupportedLocale } from '../../src/locales/config.ts'
import assert from 'node:assert/strict'
import { globSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { FluentResource } from '@fluent/bundle'
import { MESSAGE_KEYS_FILE, messageIds, messageKeysSource } from '../../scripts/i18n-keys.ts'
import { supportedLocales } from '../../src/locales/config.ts'
import { bundleFor, ftlPath } from '../../src/locales/messages.ts'

const ftl = (locale: SupportedLocale) => readFileSync(ftlPath(locale), 'utf8')
const englishIds = messageIds(ftl('en'))

/** Variable names a message uses, through selectors and variants. */
function variablesOf(node: unknown, found = new Set<string>()): Set<string> {
  if (Array.isArray(node)) for (const item of node) variablesOf(item, found)
  else if (node && typeof node === 'object') {
    const element = node as { type?: string; name?: string }
    if (element.type === 'var' && element.name) found.add(element.name)
    for (const value of Object.values(node)) variablesOf(value, found)
  }
  return found
}

const variables = (locale: SupportedLocale, id: string) =>
  [...variablesOf(bundleFor(locale).getMessage(id)?.value)].sort()

test('i18n: every .ftl parses whole (Fluent drops a broken entry silently)', () => {
  for (const locale of supportedLocales) {
    const declared = ftl(locale).match(/^-?[a-z][\w-]*\s*=/gim) ?? []
    assert.equal(
      new FluentResource(ftl(locale)).body.length,
      declared.length,
      `${locale}.ftl: an entry did not parse`,
    )
  }
})

/** Every variable any locale uses for `id`: what the call site must pass. */
const allVariables = (id: string) =>
  [...new Set(supportedLocales.flatMap((locale) => variables(locale, id)))].sort()

// A translation may need a variable English does not (grammatical gender
// selects on `$type` in es/pt/fr), but it never drops one English shows.
test('i18n: the six locales define the same messages; no translation drops a variable', () => {
  for (const locale of supportedLocales) {
    assert.deepEqual(messageIds(ftl(locale)).sort(), [...englishIds].sort(), `${locale}: ids`)
    for (const id of englishIds)
      for (const name of variables('en', id))
        assert.ok(variables(locale, id).includes(name), `${locale}/${id}: drops $${name}`)
  }
})

test('i18n: every message formats without errors in every locale', () => {
  for (const locale of supportedLocales) {
    const bundle = bundleFor(locale)
    for (const id of englishIds) {
      const vars = Object.fromEntries(allVariables(id).map((name) => [name, 'x']))
      const errors: Error[] = []
      const text = bundle.formatPattern(bundle.getMessage(id)!.value!, vars, errors)
      assert.deepEqual(errors, [], `${locale}/${id}`)
      assert.ok(text.trim(), `${locale}/${id}: empty`)
    }
  }
})

test('i18n: src/locales/message-keys.ts is current (pnpm i18n:keys)', () => {
  assert.equal(readFileSync(MESSAGE_KEYS_FILE, 'utf8'), messageKeysSource(englishIds))
})

test('i18n: every message is used by the code', () => {
  const code = globSync('src/**/*.{ts,astro}')
    .filter((file) => !file.startsWith('src/locales/'))
    .map((file) => readFileSync(file, 'utf8'))
    .join('\n')
  const unused = englishIds.filter((id) => !code.includes(`'${id}'`) && !code.includes(`"${id}"`))
  assert.deepEqual(unused, [])
})
