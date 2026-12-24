/**
 * The contract between the rehype pass (rehype-components.ts) and one
 * custom-tag renderer in ./components: everything a renderer may know about
 * the page arrives in `RenderContext`, so a renderer reads no disk and no
 * globals and can be called directly from a test.
 */
import type { Element, ElementContent, Root } from 'hast'
import type { ContentLookup } from '../content-model/site.ts'
import type { SupportedLocale } from '../locales/config.ts'
import type { LibraryPhoto } from '../utils/photos.ts'

export type RenderMode = 'site' | 'feed'

export interface RenderContext {
  /** `feed` must yield plain, non-interactive HTML: no custom elements, no `data-*` hooks. */
  mode: RenderMode
  locale: SupportedLocale
  /** This page's public path in another locale. */
  pagePath: (locale: SupportedLocale) => string
  /** The other articles; loaded only when a tag on the page sets `needsContent`. */
  content: ContentLookup | undefined
  /** The photo library (metadata only). */
  photos: () => readonly LibraryPhoto[]
  /** The element the tag sits in: decides inline versus block markup. */
  parent: Element | Root
  /** An id unique within the page (one Markdown file is one page). */
  nextId: (prefix: string) => string
}

/**
 * What a renderer returns:
 * - an element or a list of nodes replaces the tag (and is not visited again);
 * - `undefined` removes the tag;
 * - the node itself leaves the tag in place and its children are visited.
 */
export type Rendered = Element | ElementContent[] | undefined

export interface MarkdownComponent {
  /** The tag name as rehype-raw parses it: lower case. */
  tag: string
  /** Set when the output depends on the other articles (`ctx.content`). */
  needsContent?: boolean
  render: (node: Element, ctx: RenderContext) => Rendered
}
