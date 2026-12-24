/**
 * The real content tree (src/content) and the message dictionaries: what the
 * schemas, the routes and the six locales need from them. Editing content can
 * fail these tests — that is their job.
 */
import assert from 'node:assert/strict'
import { globSync, readFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { test } from 'node:test'
import { finds as externalFinds } from '../../src/data/finds.ts'
import { isSupportedLocale, supportedLocales } from '../../src/locales/config.ts'
import {
  articleSchema,
  staticPageNameSchema,
  staticPageSchema,
} from '../../src/utils/content-schema.ts'
import { parseFrontmatter } from '../../src/utils/frontmatter.ts'

const KEBAB = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const read = (file: string) => parseFrontmatter(readFileSync(file, 'utf8'))
const files = (glob: string) => globSync(glob).sort()

test('static pages: every locale × page pair exists and matches its schema', () => {
  const expected = supportedLocales.flatMap((locale) =>
    staticPageNameSchema.options.map((page) => `${locale}/${page}`),
  )
  const actual: string[] = []
  for (const file of files('src/content/pages/*/*.md')) {
    const [locale, page] = [basename(dirname(file)), basename(file, '.md')]
    const data = staticPageSchema.parse(read(file).data)
    assert.equal(data.lang, locale, `${file}: lang must match its directory`)
    assert.equal(data.page, page, `${file}: page must match its filename`)
    actual.push(`${locale}/${page}`)
  }
  assert.deepEqual(actual.sort(), expected.sort())
})

/*
 * Interactive content only works on a page whose route loads the script for
 * it. `[slug].astro` loads everything and `[locale]/index.astro` the popover
 * and the ASCII element, but `now.astro` and `photos.astro` load nothing — a
 * component in their content would render and then sit there dead. If one of
 * these pages ever needs a component, add the import to its route and remove
 * the page from the list here.
 */
test('now and photos pages use no interactive content', () => {
  const INTERACTIVE_CONTENT: [RegExp, string][] = [
    [/<Popover\b/, '<Popover> needs src/scripts/popover.ts'],
    [/^:{3,}\s*ascii\b/m, '::: ascii needs src/scripts/ascii-art.ts'],
    [/^:{3,}\s*spoiler\b/m, '::: spoiler animates via src/scripts/markdown-interactions.ts'],
    [/<TextCopy\b/, '<TextCopy> needs src/scripts/markdown-interactions.ts'],
    [/<YouTubeEmbed\b/, '<YouTubeEmbed> needs src/scripts/markdown-interactions.ts'],
    [/\{\s*term\s*=/, 'glossary terms need src/scripts/glossary.ts'],
    [/<TranslationStats\b/, '<TranslationStats> needs src/scripts/translation-stats.ts'],
  ]
  for (const page of ['now', 'photos']) {
    for (const file of files(`src/content/pages/*/${page}.md`)) {
      const body = read(file).content
      for (const [pattern, reason] of INTERACTIVE_CONTENT)
        assert.doesNotMatch(
          body,
          pattern,
          `${file}: ${reason}, but ${page}.astro loads no content scripts — add the import there first`,
        )
    }
  }
})

test('articles: schema, lang matches directory, kebab-case slug', () => {
  for (const file of files('src/content/articles/*/*.md')) {
    const data = articleSchema.parse(read(file).data)
    assert.equal(data.lang, basename(dirname(file)), `${file}: lang must match its directory`)
    assert.match(basename(file, '.md'), KEBAB, `${file}: slug must be kebab-case`)
  }
})

test('every locale directory in the content tree is registered', () => {
  for (const collection of ['articles', 'finds', 'pages'])
    for (const entry of globSync(`src/content/${collection}/*`, { withFileTypes: true })) {
      const dir = join(entry.parentPath, entry.name)
      if (entry.isDirectory())
        assert.ok(isSupportedLocale(entry.name), `${dir}: locale directory is not registered`)
    }
})

// Internal finds: English only (aliased to every locale by route), kebab-case,
// `type: find`, a title, a real date, `ai` boolean or absent.
test('finds: English only, typed, titled, dated', () => {
  for (const file of files('src/content/finds/*/*.md')) {
    const slug = basename(file, '.md')
    assert.equal(basename(dirname(file)), 'en', `${file}: internal finds must live under finds/en/`)
    assert.match(slug, KEBAB, `${file}: find slug must be kebab-case`)
    // The schema checks title, ai and the date format; a find adds its own rules.
    const data = articleSchema.parse(read(file).data)
    assert.equal(data.lang, 'en', `${file}: "lang" must be "en"`)
    assert.equal(data.type, 'find', `${file}: "type" must be "find"`)
    assert.ok(
      data.date && !Number.isNaN(data.date.getTime()),
      `${file}: "date" must be a valid publication date`,
    )
  }
})

// External finds: the feeds use `id` as the entry's identity, so it is unique
// and stable; a date, when present, is a real calendar day.
test('external finds: unique kebab-case ids, https links, real dates', () => {
  const ids = new Set<string>()
  for (const find of externalFinds) {
    assert.match(find.id, KEBAB, `${find.id}: id must be kebab-case`)
    assert.ok(!ids.has(find.id), `${find.id}: duplicate id`)
    ids.add(find.id)
    assert.ok(find.title.trim(), `${find.id}: title is required`)
    assert.equal(new URL(find.url).protocol, 'https:', `${find.id}: url must be https`)
    if (find.date !== undefined) {
      assert.match(find.date, /^\d{4}-\d{2}-\d{2}$/, `${find.id}: date must be YYYY-MM-DD`)
      assert.equal(
        new Date(`${find.date}T00:00:00Z`).toISOString().slice(0, 10),
        find.date,
        `${find.id}: date must be a real day`,
      )
    }
  }
})
