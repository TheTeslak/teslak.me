import { glob } from 'astro/loaders'
import { defineCollection } from 'astro:content'
import { contentRoots } from './content-model/roots.ts'
import { articleSchema, staticPageSchema } from './utils/content-schema.ts'

/**
 * `<locale>/<slug>.md` only: feeds, search and the SEO gate read the same
 * flat layout (src/content-model/from-fs.ts), so a nested file would be a page
 * nothing else knows about.
 */
function contentGlob(collection: 'articles' | 'finds') {
  if (contentRoots.length === 1)
    return glob({ pattern: '*/*.md', base: `./${contentRoots[0]}/${collection}` })
  return glob({
    base: '.',
    pattern: contentRoots.map((root) => `${root}/${collection}/*/*.md`),
    // The id a single root gives, `<locale>/<slug>`, not one built from the
    // whole path.
    generateId: ({ entry }) => entry.split('/').slice(-2).join('/').replace(/\.md$/, ''),
  })
}

export const collections = {
  articles: defineCollection({
    loader: contentGlob('articles'),
    schema: articleSchema,
  }),
  /**
   * Internal find pages, routed at `/{locale}/finds/{slug}`. Same schema as articles (`type: find`, plus the
   * `ai` flag); a separate collection because finds must stay out of the blog
   * and notes lists, out of "referenced by" and out of the reading sequence.
   */
  finds: defineCollection({
    loader: contentGlob('finds'),
    schema: articleSchema,
  }),
  pages: defineCollection({
    loader: glob({ pattern: '**/*.md', base: './src/content/pages' }),
    schema: staticPageSchema,
  }),
}
