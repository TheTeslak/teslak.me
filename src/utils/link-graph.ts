/**
 * Which articles link to which, read from the Markdown bodies at build time.
 *
 * The graph lets an article with no `backlink` frontmatter still show its
 * parents above the title: every article that links to it. Callers pass the
 * bodies they already have (the content collection), so this module has no
 * I/O and runs the same under Astro and plain Node.
 *
 * Every article counts, drafts included, which is how a hidden `template`
 * becomes the parent of the clip it links to.
 */
import remarkGfm from 'remark-gfm'
import remarkParse from 'remark-parse'
import { unified } from 'unified'
import { visit } from 'unist-util-visit'
import { isSupportedLocale } from '../locales/config.ts'
import { syntaxPlugins } from './markdown-syntax.ts'

export interface LinkGraphSource {
  slug: string
  /** The Markdown body, frontmatter already removed. */
  body: string
}

export interface ArticleLinkGraph {
  /** slug → slugs of the articles that link to it, in first-seen order. */
  incomingLinks: Map<string, string[]>
  /** slug → slugs it links to, in first-seen order. */
  outgoingLinks: Map<string, string[]>
}

// Parse only, never run: the tree has to tokenise like the page does (GFM as
// Astro enables it, plus the site's own syntax), but none of the pipeline's
// transforms matter for which links exist.
const parser = unified()
  .use(remarkParse)
  .use([remarkGfm, ...syntaxPlugins])
  .freeze()

// Raw HTML `<a … href="url" …>` inside an `html` node, which is how both an
// authored anchor and one inside a custom tag's content reach the tree.
const htmlLinkRE = /<a\s[^>]*?href=["']([^"']+)["']/gi
const htmlCommentRE = /<!--[\s\S]*?-->/g

/**
 * The link targets in `content`, in source order: Markdown links, reference
 * links resolved through their definitions, and raw HTML anchors. Code spans
 * and fenced code are text, not links, and images are not links either.
 */
function extractLinksFromMarkdown(content: string): string[] {
  const tree = parser.parse(content)

  // A reference may come before its definition; the first definition of a
  // label wins, as it does when the page renders.
  const definitions = new Map<string, string>()
  visit(tree, 'definition', (node) => {
    if (!definitions.has(node.identifier)) definitions.set(node.identifier, node.url)
  })

  const links: string[] = []
  visit(tree, (node) => {
    if (node.type === 'link') links.push(node.url)
    else if (node.type === 'linkReference') {
      const url = definitions.get(node.identifier)
      if (url) links.push(url)
    } else if (node.type === 'html') {
      for (const match of node.value.replace(htmlCommentRE, '').matchAll(htmlLinkRE)) {
        if (match[1]) links.push(match[1])
      }
    }
  })
  return links
}

// `loadSite()` builds the graph again each time a page with `<ArticleLinks>`
// or `<TranslationStats>` renders, and parsing is most of the cost. Only the
// last call's bodies are kept, so an edited article in `astro dev` does not
// leave its old text behind.
let linksByBody = new Map<string, readonly string[]>()

function linksOf(body: string, previous: Map<string, readonly string[]>) {
  let links = linksByBody.get(body) ?? previous.get(body)
  if (!links) links = extractLinksFromMarkdown(body)
  linksByBody.set(body, links)
  return links
}

function resolveSlugFromLink(rawLink: string, knownSlugs: Set<string>): string | undefined {
  if (!rawLink) return undefined

  let link = rawLink.trim()
  if (link.startsWith('<') && link.endsWith('>')) link = link.slice(1, -1).trim()

  // External, protocol-relative, mail, phone and in-page links.
  if (/^(?:https?:|\/\/|mailto:|tel:|#)/i.test(link)) return undefined

  link = link.split(/[?#]/)[0].replace(/^\/+|\/+$/g, '')
  if (!link) return undefined

  // `ru/article-slug` and `article-slug` both name the article.
  const parts = link.split('/')
  if (parts.length > 0 && isSupportedLocale(parts[0])) parts.shift()

  return parts.length === 1 && knownSlugs.has(parts[0]) ? parts[0] : undefined
}

export function buildArticleLinkGraph(sources: readonly LinkGraphSource[]): ArticleLinkGraph {
  const knownSlugs = new Set(sources.map((source) => source.slug))
  const incoming = new Map<string, Set<string>>()
  const outgoing = new Map<string, Set<string>>()
  for (const slug of knownSlugs) {
    incoming.set(slug, new Set())
    outgoing.set(slug, new Set())
  }

  // Every translation of a slug contributes; the graph is per slug. Bodies are
  // grouped by slug in first-seen order, so the order of several parents
  // follows the order callers pass sources in (by locale in config order, then
  // by file name).
  const bodiesBySlug = new Map<string, string[]>()
  for (const { slug, body } of sources) {
    const list = bodiesBySlug.get(slug) ?? []
    list.push(body)
    bodiesBySlug.set(slug, list)
  }
  const previous = linksByBody
  linksByBody = new Map()
  for (const [sourceSlug, bodies] of bodiesBySlug) {
    for (const body of bodies) {
      for (const rawLink of linksOf(body, previous)) {
        const targetSlug = resolveSlugFromLink(rawLink, knownSlugs)
        if (targetSlug && targetSlug !== sourceSlug) {
          outgoing.get(sourceSlug)?.add(targetSlug)
          incoming.get(targetSlug)?.add(sourceSlug)
        }
      }
    }
  }

  return {
    incomingLinks: new Map([...incoming].map(([slug, set]) => [slug, [...set]])),
    outgoingLinks: new Map([...outgoing].map(([slug, set]) => [slug, [...set]])),
  }
}
