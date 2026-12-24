/**
 * The remark plugins that add this site's own Markdown syntax (micromark
 * extensions), as opposed to transforming the tree. The render pipeline and
 * the link graph both take the list from here, so a body is tokenised the same
 * way in both. Its own module because `link-graph.ts` cannot import
 * `markdown-pipeline.ts`: that would close an import cycle through `from-fs.ts`.
 */
import remarkInlineAttrsSyntax from './remark-inline-attrs-syntax.ts'
import remarkMarkSyntax from './remark-mark-syntax.ts'

export const syntaxPlugins = [remarkMarkSyntax, remarkInlineAttrsSyntax]
