/**
 * The one reader of articles and finds: pages (through `from-astro.ts`), the
 * Node build scripts (feeds, sitemap, search index) and the Markdown pipeline
 * all get their records here. Read straight from `src/content` with `fs.glob`
 * and `../utils/frontmatter.ts`, because `astro:content` does not exist
 * outside Vite.
 *
 * Same layout as `content.config.ts` globs (`<locale>/<slug>.md`) and same
 * schema; `from-astro.ts` fails the build when the two see different files.
 * Relative `.ts` imports only.
 */
import type { ContentCollection, ContentRecord, ContentSource } from './record.ts'
import type { Site } from './site.ts'
import { glob, readFile } from 'node:fs/promises'
import { basename } from 'node:path'
import { supportedLocales } from '../locales/config.ts'
import { articleSchema } from '../utils/content-schema.ts'
import { parseFrontmatter } from '../utils/frontmatter.ts'
import { toRecords } from './record.ts'
import { contentRoots } from './roots.ts'
import { buildSite } from './site.ts'

const COLLECTIONS: readonly ContentCollection[] = ['articles', 'finds']

async function readSources(collection: ContentCollection): Promise<ContentSource[]> {
  const sources: ContentSource[] = []
  for (const locale of supportedLocales) {
    const files = await Array.fromAsync(
      glob(contentRoots.map((root) => `${root}/${collection}/${locale}/*.md`)),
    )
    for (const file of files.sort()) {
      const filename = basename(file)
      const parsed = parseFrontmatter(await readFile(file, 'utf-8'))
      sources.push({
        collection,
        locale,
        slug: filename.replace(/\.md$/, ''),
        data: articleSchema.parse(parsed.data),
        body: parsed.content,
        file,
      })
    }
  }
  return sources
}

/** Articles, then finds; each record says which `collection` it came from. */
export async function loadRecords(): Promise<ContentRecord[]> {
  const sources = await Promise.all(COLLECTIONS.map(readSources))
  return toRecords(sources.flat())
}

/** Not cached: every caller gets the content as it is on disk now. */
export async function loadSite(): Promise<Site> {
  return buildSite(await loadRecords())
}
