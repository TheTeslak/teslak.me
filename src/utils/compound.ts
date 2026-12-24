/** What a compound article's pages and its joined text both need. */
import type { ContentRecord } from '~/content-model/record'
import type { Compound } from '~/content-model/site'
import type { SupportedLocale } from '~/utils/i18n'
import { joinedId } from '~/scripts/markup'

export interface TocHeading {
  depth: number
  slug: string
  text: string
  group?: string
  href?: string
}

/** Where the joined text is served (src/pages/parts); closed to crawlers in robots.txt. */
export const partsPath = (locale: SupportedLocale, hub: string) => `/parts/${locale}/${hub}`

/** The element id of a part's section, the same on every page. */
export const partId = (slug: string) => joinedId('part', slug)

/**
 * One table of contents for the whole article: the parts, and under each its
 * h2. Ids are as they are on the page of `current`, where the other parts are
 * joined with prefixed ones.
 */
export async function compoundToc(
  { hub, parts }: Compound,
  current: string,
  headingsOf: (record: ContentRecord) => Promise<{ depth: number; slug: string; text: string }[]>,
): Promise<TocHeading[]> {
  const chapters = await Promise.all(
    [hub, ...parts].map(async (record): Promise<TocHeading[]> => {
      const { slug: group, path } = record
      const sections = (await headingsOf(record))
        .filter((heading) => heading.depth === 2)
        .map(({ slug, text }) => ({
          depth: 3,
          slug: group === current ? slug : joinedId(group, slug),
          text,
          group,
          href: `${path}#${slug}`,
        }))
      return [{ depth: 2, slug: partId(group), text: record.title, group, href: path }, ...sections]
    }),
  )
  return chapters.flat()
}
