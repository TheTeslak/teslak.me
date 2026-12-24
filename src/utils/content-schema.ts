// Frontmatter schemas for articles and static pages. Both are `.strict()`: an unknown or
// misspelt key fails the build instead of being ignored.
import { z } from 'astro/zod'
import { supportedLocales } from '../locales/config.ts'

export const localeSchema = z.enum(supportedLocales)

/**
 * An image inlined into the page title: the home page puts the avatar before
 * "Teslak" and links both to who-is-teslak. `text` is the run of the title
 * that becomes the link; `r` the avatar size.
 */
export const picSchema = z
  .object({
    src: z.string().min(1),
    r: z.enum(['full', 'md', 'sm']).optional(),
    link: z.string().min(1).optional(),
    text: z.string().min(1).optional(),
  })
  .strict()
/**
 * Any value only marks the page as art-capable; the style shown is the
 * reader's ↑/↓ choice (`src/scripts/art-router.ts`). `random` stays valid
 * because content uses it with exactly that meaning.
 */
export const artSchema = z.enum(['random', 'plum', 'cellular', 'topography'])
/**
 * Enumerated rather than a free `type` string split on `+`: the point of this
 * schema is that `tests/unit/content.test.ts` catches a typo like `note+darft`, and a regex
 * that accepts any combination would not. Add combinations here as content
 * needs them.
 */
export const articleTypeSchema = z.enum([
  'blog',
  'note',
  'draft',
  'blog+draft',
  'note+draft',
  'clip',
  'clipping',
  'find',
  'hidden',
  'blog+hidden',
  'note+hidden',
])

export const articleSchema = z
  .object({
    title: z.string().min(1),
    display: z.string().min(1).optional(),
    date: z.coerce.date().optional(),
    updated: z.coerce.date().optional(),
    lang: localeSchema,
    description: z.string().min(1).optional(),
    subtitle: z.string().min(1).optional(),
    type: articleTypeSchema.default('blog'),
    /**
     * Finds only: the text was synthesised by a model from the author's
     * conversations with it. Drives which of the two badges the header shows
     * (`badge-synthetic-trigger` vs `badge-synthesis-trigger`). The schema is
     * `.strict()`, so it has to be declared here even though nothing else uses
     * it.
     */
    ai: z.boolean().optional(),
    draft: z.boolean().optional(),
    open: z.boolean().optional(),
    profile: z.boolean().optional(),
    tags: z.array(z.string().min(1)).optional(),
    hashtags: z.array(z.string().min(1)).optional(),
    art: artSchema.optional(),
    audio: z
      .union([
        z.boolean(),
        z
          .object({
            url: z.string().min(1),
            duration: z.string().min(1).optional(),
            title: z.string().min(1).optional(),
            artist: z.string().min(1).optional(),
            downloadUrl: z.string().min(1).optional(),
            sourceTextUpdatedAt: z.coerce.date().optional(),
          })
          .strict(),
      ])
      .optional(),
    image: z.string().min(1).optional(),
    duration: z.union([z.number().positive(), z.string().min(1)]).optional(),
    place: z.string().min(1).optional(),
    placeLink: z.string().min(1).optional(),
    redirect: z.string().min(1).optional(),
    robots: z.string().min(1).optional(),
    excerpt: z.string().min(1).optional(),
    upcoming: z.boolean().optional(),
    backlink: z.union([z.string().min(1), z.array(z.string().min(1)).min(1)]).optional(),
    /**
     * Makes this file the opening of a compound article: the slugs of its
     * parts, in reading order. Each part stays an article with its own file,
     * address and dates; readers get them joined (src/scripts/compound.ts).
     */
    parts: z.array(z.string().min(1)).min(1).optional(),
    /**
     * The square picture of a compound article in lists. Any shape is cropped to
     * the middle; without it, `image` is.
     */
    cover: z.string().min(1).optional(),
    tocAlwaysOn: z.boolean().optional(),
    pic: picSchema.optional(),
    recording: z.string().min(1).optional(),
    mastodon: z.string().min(1).optional(),
    telegram: z.string().min(1).optional(),
    twitter: z.string().min(1).optional(),
    sources: z.boolean().optional(),
    class: z.string().min(1).optional(),
    wrapperClass: z.string().min(1).optional(),
  })
  .strict()

export const staticPageNameSchema = z.enum([
  'home',
  'articles',
  'notes',
  'now',
  'photos',
  'projects',
  'finds',
])

export const staticPageSchema = z
  .object({
    page: staticPageNameSchema,
    lang: localeSchema,
    title: z.string().min(1),
    description: z.string().min(1).optional(),
    display: z.string().min(1).optional(),
    /** Social image; when absent the layout falls back to the generated card. */
    image: z.string().min(1).optional(),
    art: artSchema.optional(),
    pic: picSchema.optional(),
  })
  .strict()

export type ArticleFrontmatter = z.infer<typeof articleSchema>
export type StaticPageFrontmatter = z.infer<typeof staticPageSchema>
export type StaticPageName = z.infer<typeof staticPageNameSchema>
