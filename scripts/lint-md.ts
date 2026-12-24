/**
 * `pnpm lint:md [files…]` — every Markdown file through the site pipeline
 * exactly as the build runs it, reporting what the build would stop on and
 * what it would let through silently, as `file:line:col`:
 *
 *   src/content/articles/ru/x.md:42:1  error    unknown component or HTML tag: <PhotoShowcse> …
 *   src/content/articles/ru/x.md:17:1  warning  image without alt: …
 *
 * Without arguments, the whole content tree. Exits 1 on an error; warnings
 * only inform. Runs in `prebuild`, so a build lists every broken file at once
 * instead of stopping at the first.
 */
import type { Root as HastRoot } from 'hast'
import type { Root as MdastRoot } from 'mdast'
import type { Plugin } from 'unified'
import { readFileSync } from 'node:fs'
import { relative, resolve } from 'node:path'
import process from 'node:process'
import { pathToFileURL } from 'node:url'
import { createMarkdownProcessor } from '@astrojs/markdown-remark'
import { visit } from 'unist-util-visit'
import { parseFrontmatter } from '../src/utils/frontmatter.ts'
import {
  markdownProcessorOptions,
  remarkPlugins,
  siteRehypePlugins,
} from '../src/utils/markdown-pipeline.ts'
import { listFiles } from './lib/files.ts'

interface Diagnostic {
  line?: number
  column?: number
  reason: string
  fatal: boolean
}

/** The file being rendered, grabbed first: a failing plugin stops the rest of the run. */
const capture: { file?: { messages: Diagnostic[] } } = {}
const captureFile: Plugin<[], MdastRoot> = () => (_tree, file) => {
  capture.file = file as unknown as { messages: Diagnostic[] }
}
/** What the current file reported; a function, so a reset is not narrowed away. */
const reported = (): Diagnostic[] => capture.file?.messages ?? []

const BLOCKS = new Set(
  'div section figure blockquote details ul ol table pre h1 h2 h3 h4 h5 h6'.split(' '),
)

/**
 * A paragraph that opens with a block element renders without a complaint, and
 * the browser then splits it. Checked on the finished tree, since it is usually
 * a component that puts the block there.
 */
const blockInParagraph: Plugin<[], HastRoot> = () => (tree, file) => {
  visit(tree, 'element', (node) => {
    if (node.tagName !== 'p') return
    const first = node.children.find((child) => child.type !== 'text' || child.value.trim())
    if (first?.type === 'element' && BLOCKS.has(first.tagName))
      file.message(`<${first.tagName}> inside a paragraph`, { place: node.position }).fatal = true
  })
}

const processor = await createMarkdownProcessor({
  ...markdownProcessorOptions,
  remarkPlugins: [captureFile, ...remarkPlugins],
  rehypePlugins: [...siteRehypePlugins, blockInParagraph],
})

const CONTENT = 'src/content'
const args = process.argv.slice(2).filter((arg) => arg !== '--')
const files = args.length
  ? args.map((file) => relative(process.cwd(), resolve(file)))
  : listFiles(CONTENT)
      .filter((file) => file.endsWith('.md'))
      .map((file) => `${CONTENT}/${file}`)

let errors = 0
let warnings = 0
for (const file of files) {
  const source = readFileSync(file, 'utf8')
  const { data, content } = parseFrontmatter(source)
  // The pipeline sees the body only; positions are shifted back to the file.
  const offset = source.slice(0, source.length - content.length).split('\n').length - 1
  const at = (line?: number, column?: number) =>
    `${file}:${line ? line + offset : 1}:${column ?? 1}`
  const shift = (reason: string) =>
    reason.replace(/ at (\d+):(\d+)/g, (_m, line: string, column: string) => {
      return ` at ${Number(line) + offset}:${column}`
    })

  capture.file = undefined
  const diagnostics: Diagnostic[] = []
  // Astro prints a failing render's whole error object; the line below says it better.
  const consoleError = console.error
  console.error = () => {}
  try {
    await processor.render(content, { fileURL: pathToFileURL(resolve(file)), frontmatter: data })
  } catch (error) {
    // `file.fail` has already put the message into the file; anything else has not.
    const message = error as Partial<Diagnostic> & { message?: string }
    if (!reported().includes(error as Diagnostic))
      diagnostics.push({
        line: message.line,
        column: message.column,
        reason: message.reason ?? message.message ?? String(error),
        fatal: true,
      })
  } finally {
    console.error = consoleError
  }
  diagnostics.unshift(...reported().map((m) => ({ ...m, fatal: !!m.fatal })))
  for (const { line, column, reason, fatal } of diagnostics) {
    if (fatal) errors++
    else warnings++
    console.log(`${at(line, column)}  ${fatal ? 'error  ' : 'warning'}  ${shift(reason)}`)
  }
}

console.log(`[lint:md] ${files.length} file(s): ${errors} error(s), ${warnings} warning(s)`)
if (errors) process.exitCode = 1
