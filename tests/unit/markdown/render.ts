/**
 * The site and feed Markdown processors exactly as the build configures them
 * (src/utils/markdown-pipeline.ts), for the fixtures.
 */
import { createMarkdownProcessor } from '@astrojs/markdown-remark'
import { components } from '../../../src/markdown/components/registry.ts'
import {
  feedRehypePlugins,
  markdownProcessorOptions,
  remarkPlugins,
  siteRehypePlugins,
} from '../../../src/utils/markdown-pipeline.ts'

const processors = {
  site: createMarkdownProcessor({
    ...markdownProcessorOptions,
    remarkPlugins: [...remarkPlugins],
    rehypePlugins: [...siteRehypePlugins],
  }),
  feed: createMarkdownProcessor({
    ...markdownProcessorOptions,
    remarkPlugins: [...remarkPlugins],
    rehypePlugins: [...feedRehypePlugins],
  }),
}

export interface RenderOptions {
  locale?: string
  feed?: boolean
  collection?: string
  fileURL?: URL
  frontmatter?: Record<string, unknown>
}

export async function render(markdown: string, options: RenderOptions = {}) {
  const { locale = 'en', feed = false, collection = 'articles', frontmatter = {} } = options
  const fileURL =
    options.fileURL ?? new URL(`file:///tmp/content/${collection}/${locale}/fixture.md`)
  const processor = await processors[feed ? 'feed' : 'site']
  return (await processor.render(markdown, { fileURL, frontmatter })).code
}

/** The plugins report a diagnostic on stderr before throwing; keep the run quiet. */
export async function renderError(markdown: string, options: RenderOptions = {}) {
  const originalError = console.error
  console.error = () => {}
  try {
    await render(markdown, options)
  } catch (error) {
    return error
  } finally {
    console.error = originalError
  }
  return undefined
}

/**
 * Raw custom tags that must never survive rendering, on the site or in a feed.
 * `ascii-art` is the one the site keeps, as a custom element.
 */
export const CUSTOM_TAG_RE = new RegExp(
  `<(?:${components
    .map((component) => component.tag)
    .filter((tag) => tag !== 'ascii-art')
    .join('|')})\\b`,
  'i',
)

/** Interactive markup a feed reader must never receive. */
export const FEED_INTERACTIVE_RE =
  /<(?:info-popover|ascii-art|lightning-glow)\b|data-lightning-|data-glossary-term|data-text-copy|data-youtube-embed|class="table-of-contents"/
