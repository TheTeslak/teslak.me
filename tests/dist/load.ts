/**
 * Shared, cached access to the built site for the `tests/dist` layer. Every
 * HTML file is read and parsed once per test file (rehype-parse → hast), then
 * queried with hast-util-select. The tree is `dist/` unless `DIST_DIR` points
 * elsewhere (so the layer can be shown to report failures on a broken copy).
 */
import type { Element, Root } from 'hast'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { matchesGlob, resolve } from 'node:path'
import process from 'node:process'
import { select, selectAll } from 'hast-util-select'
import { toString } from 'hast-util-to-string'
import { find, html as htmlSchema } from 'property-information'
import rehypeParse from 'rehype-parse'
import { unified } from 'unified'
import { listFiles } from '../../scripts/lib/files.ts'
import { loadSite } from '../../src/content-model/from-fs.ts'
import { supportedLocales } from '../../src/locales/config.ts'

export { select, selectAll, toString }

export const distDir = resolve(process.env.DIST_DIR || 'dist')

/** `dist/`-relative path → absolute path. */
export const distPath = (path: string) => resolve(distDir, path.replace(/^\/+/, ''))

export function exists(path: string) {
  return existsSync(distPath(path)) && statSync(distPath(path)).isFile()
}

const texts = new Map<string, string>()
/** Raw text of a `dist/` file, cached. */
export function read(path: string) {
  let text = texts.get(path)
  if (text === undefined) {
    text = readFileSync(distPath(path), 'utf8')
    texts.set(path, text)
  }
  return text
}

/**
 * `dist/`-relative paths of the files matching `glob`, sorted. Dot entries
 * count (`.gitkeep`): a segment's leading dot is ignored when matching.
 */
export function files(glob: string) {
  return (existsSync(distDir) ? listFiles(distDir) : []).filter(
    (file) => matchesGlob(file, glob) || matchesGlob(file.replace(/(^|\/)\./g, '$1'), glob),
  )
}

const documentParser = unified().use(rehypeParse)
const fragmentParser = unified().use(rehypeParse, { fragment: true })
const trees = new Map<string, Root>()

/** The parsed document of a `dist/` HTML file, cached. */
export function page(path: string): Root {
  let tree = trees.get(path)
  if (!tree) {
    tree = documentParser.parse(read(path))
    trees.set(path, tree)
  }
  return tree
}

export function parseFragment(html: string): Root {
  return fragmentParser.parse(html)
}

/**
 * Every emitted HTML page, `dist/`-relative (`en/some-article.html`). Not
 * `parts/`: those are fragments compound articles load, not pages.
 */
export const htmlPages = files('**/*.html').filter((file) => !file.startsWith('parts/'))

/** An attribute as written in HTML (`data-photo-id`, `class`, `hreflang`), or undefined. */
export function attr(node: Element | undefined, name: string): string | undefined {
  if (!node) return undefined
  const info = find(htmlSchema, name)
  const value = node.properties[info.property]
  if (value === undefined || value === null || value === false) return undefined
  if (value === true) return ''
  if (Array.isArray(value)) return value.join(info.commaSeparated ? ',' : ' ')
  return String(value)
}

/** `<meta property=…>` or `<meta name=…>` content. */
export function meta(tree: Root, key: string) {
  const node =
    select(`meta[property="${key}"]`, tree) ?? select(`meta[name="${key}"]`, tree) ?? undefined
  return attr(node, 'content')
}

let css: string | undefined
/** Every stylesheet the build emitted, concatenated. */
export function builtCss() {
  css ??= files('_astro/*.css')
    .map((path) => read(path))
    .join('\n')
  return css
}

/**
 * Collects every violation of one invariant, then fails once with the full
 * list — so one test reports all offending pages, not just the first.
 */
export function violations() {
  const list: string[] = []
  return {
    add: (message: string) => list.push(message),
    check(condition: unknown, message: string) {
      if (!condition) list.push(message)
    },
    assertNone() {
      if (list.length)
        throw new Error(`${list.length} violation(s):\n- ${list.slice(0, 50).join('\n- ')}`)
    },
  }
}

const site = await loadSite()

/**
 * The emitted pages whose Markdown source contains `needle`: articles and
 * finds through their routes (a fallback alias renders its source's body),
 * plus the static pages. Lets a test say "exactly where the content uses it"
 * instead of naming an article.
 */
export function sourcePagesUsing(needle: string): string[] {
  const pages = new Set<string>()
  for (const collection of ['articles', 'finds'] as const)
    for (const route of site.routes(collection))
      if (route.record.body.includes(needle))
        pages.add(
          collection === 'finds'
            ? `${route.locale}/finds/${route.slug}.html`
            : `${route.locale}/${route.slug}.html`,
        )
  for (const locale of supportedLocales)
    for (const file of listFiles(`src/content/pages/${locale}`)) {
      const name = file.replace(/\.md$/, '')
      if (readFileSync(`src/content/pages/${locale}/${file}`, 'utf8').includes(needle))
        pages.add(name === 'home' ? `${locale}.html` : `${locale}/${name}.html`)
    }
  return [...pages].sort()
}
