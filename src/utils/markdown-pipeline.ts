import type {
  RehypePlugins,
  RemarkPlugins,
  UnifiedProcessorOptions,
} from '@astrojs/markdown-remark'
import type { Options as RehypeExternalLinksOptions } from 'rehype-external-links'
import type { RehypeComponentsOptions } from '../markdown/rehype-components.ts'
import rehypeExternalLinks from 'rehype-external-links'
import rehypeRaw from 'rehype-raw'
import remarkBreaks from 'remark-breaks'
import { loadSite } from '../content-model/from-fs.ts'
import { rehypeDiagnostics, remarkImageAlt } from '../markdown/diagnostics.ts'
import rehypeComponents from '../markdown/rehype-components.ts'
import { syntaxPlugins } from './markdown-syntax.ts'
import { getPhotos } from './photos.ts'
import rehypeAttributify from './rehype-attributify.ts'
import rehypeHeadingsToc from './rehype-headings-toc.ts'
import rehypeImageFigures from './rehype-image-figures.ts'
import rehypeSources from './rehype-sources.ts'
import remarkAlertLooks from './remark-alert-looks.ts'
import remarkAlertTitles from './remark-alert-titles.ts'
import remarkAscii from './remark-ascii.ts'
import remarkAttrDiagnostics from './remark-attr-diagnostics.ts'
import remarkBlockComponents from './remark-block-components.ts'
import remarkComponentClose from './remark-component-close.ts'
import remarkPopoverParagraphs from './remark-popover-paragraphs.ts'
import remarkSingleTilde from './remark-single-tilde.ts'
import remarkSourceRefScope from './remark-source-ref-scope.ts'
import remarkSpoiler from './remark-spoiler.ts'

// The Markdown pipeline, one plugin list for the site, the feeds and the unit tests.
//
// The exports are typed with Astro's plugin-list types so that the one place
// where our unified plugins meet Astro's pipeline is also the one place that
// has to agree with it: `astro.config.ts` and the Node scripts (rss,
// tests/unit/markdown) can pass these straight to `unified()` without casts.
export const remarkPlugins: RemarkPlugins = [
  remarkSingleTilde,
  // New syntax goes in markdown-syntax.ts, not here: the link graph needs it too.
  ...syntaxPlugins,
  remarkComponentClose,
  remarkBlockComponents,
  // After the self-closing pass, so the tags it sees are explicit pairs.
  remarkPopoverParagraphs,
  // Before the spoiler pass: both use `:::`, and each only claims blocks whose
  // opening marker names it.
  remarkAscii,
  remarkSpoiler,
  remarkAttrDiagnostics,
  remarkAlertLooks,
  remarkAlertTitles,
  remarkBreaks,
  // Last: it marks raw HTML anchors after every other pass has produced its
  // `html` nodes.
  remarkSourceRefScope,
  remarkImageAlt,
]

export const markdownProcessorOptions: UnifiedProcessorOptions = {
  // Keep authored punctuation stable in the site, feeds, and test processor.
  smartypants: false,
}

// External links open in a new tab with `rel="noopener"`; a `rel` written by
// the author or a component (AppLink's `noopener noreferrer`) is kept.
const externalLinks: RehypeExternalLinksOptions = {
  target: '_blank',
  rel: (element) => {
    const rel = element.properties?.rel
    return Array.isArray(rel) && rel.length ? rel.map(String) : ['noopener']
  },
}

/**
 * Where `<ArticleLinks>` and `<TranslationStats>` look up the other articles.
 * By default the content on disk, read fresh each time a page that uses them
 * renders (a handful of pages), so `astro dev` never shows a stale list; the
 * feed script passes the records it already loaded.
 */
export type ContentSourceFn = NonNullable<RehypeComponentsOptions['content']>

export function createSiteRehypePlugins(content: ContentSourceFn = loadSite): RehypePlugins {
  return [
    rehypeRaw,
    // Before anything turns a tag into markup; the site pipeline only, since
    // the feeds render the same files.
    rehypeDiagnostics,
    // Attributify classes and `:prop` bindings in raw HTML, before anything
    // reads attributes (rehype-attributify.ts).
    rehypeAttributify,
    rehypeSources,
    [rehypeComponents, { content, photos: getPhotos } satisfies RehypeComponentsOptions],
    rehypeHeadingsToc,
    [rehypeExternalLinks, externalLinks],
    rehypeImageFigures,
  ]
}

export function createFeedRehypePlugins(content: ContentSourceFn = loadSite): RehypePlugins {
  return [
    rehypeRaw,
    // Attributify classes and `:prop` bindings in raw HTML, before anything
    // reads attributes (rehype-attributify.ts).
    rehypeAttributify,
    rehypeSources,
    [
      rehypeComponents,
      { mode: 'feed', content, photos: getPhotos } satisfies RehypeComponentsOptions,
    ],
    [rehypeHeadingsToc, { permalinks: false, toc: false }],
    [rehypeExternalLinks, externalLinks],
    // Plain original `src` (made absolute by scripts/rss.ts), no `srcset`.
    [rehypeImageFigures, { mode: 'feed' }],
  ]
}

/** The site pipeline as `astro.config.ts` uses it (and the Markdown unit tests). */
export const siteRehypePlugins: RehypePlugins = createSiteRehypePlugins()

/** The feed pipeline with the on-disk content (unit tests); rss.ts passes its own. */
export const feedRehypePlugins: RehypePlugins = createFeedRehypePlugins()
