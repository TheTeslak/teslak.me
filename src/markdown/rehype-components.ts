/**
 * Replaces the custom tags in plain `.md` content (`<Tweet>`, `<Popover>`, …)
 * with static HTML at build time, after rehype-raw. Astro maps components
 * only in MDX, and the feeds need the same content without a browser, so
 * nothing here is rendered client-side: behaviour attaches to the emitted
 * `data-*` hooks (src/scripts/markdown-interactions.ts and friends).
 *
 * Runs under plain Node for the feeds: relative `.ts` imports only.
 */
import type { Element, Root } from 'hast'
import type { Plugin } from 'unified'
import type { ContentLookup } from '../content-model/site.ts'
import type { SupportedLocale } from '../locales/config.ts'
import type { LibraryPhoto } from '../utils/photos.ts'
import type { RenderContext, RenderMode } from './component.ts'
import { visit } from 'unist-util-visit'
import { contentFile, pathOf } from '../content-model/paths.ts'
import { componentsByTag } from './components/registry.ts'

export interface RehypeComponentsOptions {
  mode?: RenderMode
  /**
   * The articles, for the tags that set `needsContent`. Called only when a
   * page uses one of them; without it those tags render nothing.
   */
  content?: () => ContentLookup | Promise<ContentLookup>
  /** The photo library, for `<PhotoShowcase>`; called only when a page uses it. */
  photos?: () => readonly LibraryPhoto[]
}

function noPhotos(): never {
  throw new Error('[rehype-components] <PhotoShowcase> needs the `photos` option')
}

const rehypeComponents: Plugin<[RehypeComponentsOptions?], Root> = (options = {}) => {
  const mode = options.mode || 'site'
  const photos = options.photos ?? noPhotos
  return async (tree, file) => {
    let needsContent = false
    visit(tree, 'element', (node: Element) => {
      if (componentsByTag.get(node.tagName)?.needsContent) needsContent = true
    })
    const content = needsContent ? await options.content?.() : undefined

    // Which page this file is: its language, and its own path in any locale
    // (src/content-model/paths.ts). A file outside src/content (a fixture)
    // reads as an English page at the locale root.
    const page = contentFile(String(file?.path ?? file?.history?.[0] ?? ''))
    const locale: SupportedLocale = page?.locale ?? 'en'
    const pagePath = (target: SupportedLocale) => (page ? pathOf(page, target) : `/${target}`)
    const idCounts = new Map<string, number>()
    const nextId = (prefix: string) => {
      const n = (idCounts.get(prefix) ?? 0) + 1
      idCounts.set(prefix, n)
      return `${prefix}-${n}`
    }

    visit(tree, 'element', (node: Element, index, parent) => {
      if (!parent || typeof index !== 'number') return
      if (mode === 'feed') {
        const classes = Array.isArray(node.properties?.className) ? node.properties.className : []
        if (classes.includes('table-of-contents')) {
          parent.children.splice(index, 1)
          return index
        }
        // A glossary term is an interactive span (glossary.ts); a feed
        // reader gets its visible text.
        if (node.properties?.dataGlossaryTerm !== undefined) {
          parent.children.splice(index, 1, ...node.children)
          return index
        }
      }

      const component = componentsByTag.get(node.tagName)
      if (!component) return
      const ctx: RenderContext = { mode, locale, pagePath, content, photos, parent, nextId }
      const rendered = component.render(node, ctx)
      if (rendered === node) return
      const replacement =
        rendered === undefined ? [] : Array.isArray(rendered) ? rendered : [rendered]
      parent.children.splice(index, 1, ...replacement)
      return index + replacement.length
    })
  }
}

export default rehypeComponents
