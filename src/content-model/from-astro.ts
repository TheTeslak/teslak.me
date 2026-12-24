/**
 * The content model for the pages.
 *
 * The records come from `from-fs.ts`, the reader the Node scripts use, so a
 * page, the feeds, the sitemap and the search index cannot disagree about a
 * file. Astro's content collections are used for one thing only: the entry
 * that `render()` turns into HTML.
 */
import type { CollectionEntry } from 'astro:content'
import type { ContentRecord } from './record.ts'
import type { Site } from './site.ts'
import { getCollection } from 'astro:content'
import { loadSite } from './from-fs.ts'

export type ContentEntry = CollectionEntry<'articles'> | CollectionEntry<'finds'>

export interface AstroContent {
  site: Site
  /** The collection entry a record was built from, for `render()`. */
  entryFor: (record: ContentRecord) => ContentEntry
}

/** Keyed by file, not by entry id: Astro slugifies ids, a record keeps the file name. */
const fileOf = (collection: string, entry: ContentEntry) =>
  (entry.filePath ?? `src/content/${collection}/${entry.id}.md`).replaceAll('\\', '/')

async function load(): Promise<AstroContent> {
  const [site, ...collections] = await Promise.all([
    loadSite(),
    ...(['articles', 'finds'] as const).map(async (collection) => ({
      collection,
      entries: await getCollection(collection),
    })),
  ])

  const entries = new Map<string, ContentEntry>()
  for (const { collection, entries: list } of collections)
    for (const entry of list) entries.set(fileOf(collection, entry), entry)

  // Both sides glob the same tree; a file only one of them sees (a nested
  // folder, a stale content cache) would be a page without a body or a body
  // without a page, so it stops the build here with every such file named.
  const files = new Set(site.records.map((record) => record.file))
  const unmatched = [
    ...[...files].filter((file) => !entries.has(file)).map((file) => `${file}: no Astro entry`),
    ...[...entries.keys()].filter((file) => !files.has(file)).map((file) => `${file}: no record`),
  ]
  if (unmatched.length)
    throw new Error(`[content] collections and records differ:\n  ${unmatched.join('\n  ')}`)

  return {
    site,
    entryFor(record) {
      const entry = entries.get(record.file)
      if (!entry) throw new Error(`[content] missing ${record.collection} entry "${record.id}"`)
      return entry
    },
  }
}

let cache: Promise<AstroContent> | undefined

/**
 * Built once per build. In dev every call reads the collections again, so an
 * edited file shows up and a failed load (a frontmatter typo) is not replayed
 * after it is fixed; a rejected promise is never kept either way.
 */
export function getContent(): Promise<AstroContent> {
  if (import.meta.env.DEV) return load()
  if (!cache) {
    cache = load()
    cache.catch(() => {
      cache = undefined
    })
  }
  return cache
}
