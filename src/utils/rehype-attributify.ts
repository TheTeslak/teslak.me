import type { Element, Properties, Root } from 'hast'
import type { Plugin } from 'unified'
import { visit } from 'unist-util-visit'

/**
 * Content writes raw HTML the UnoCSS-attributify way:
 *
 *   <p flex="~ gap-4 wrap" class="mt--2!">
 *   <span op75 i-simple-icons-signal />
 *   <span font-mono>…</span>
 *
 * and binds props on custom components with `:prop` and a JS literal:
 *
 *   <PhotoShowcase mode="grid" :limit="8" />
 *   <ArticleLinks :links="['who-is-teslak', 'robophobia']" />
 *
 * Content is left as written, so this pass gives both their intended meaning
 * at build time, for the site and the feeds alike:
 *
 * - On standard HTML elements, an attribute that is not a real HTML attribute
 *   becomes classes by UnoCSS's own attributify rule (`variantAttributify`):
 *   a valueless attribute or a `~` token is the name itself, every other token
 *   is `name-token`, variant prefixes kept (`hover:op100` → `hover:name-op100`).
 *   `flex="~ gap-4 wrap"` → `flex flex-gap-4 flex-wrap`.
 * - An element whose classes include an icon (`i-*`) and that names nothing
 *   (no `aria-label`, no text) is decorative: it gets `aria-hidden="true"`.
 * - On custom components, `:prop` / `v-bind:prop` lose the prefix and their JS
 *   literal is reduced to the plain string the renderers read: an array becomes
 *   a comma list, a quoted string its contents.
 *
 * Classes produced here exist only in content, so UnoCSS would never see them;
 * `attributifyClassesInHtml` is the same rule over raw source, used as an
 * extractor in `uno.config.ts`.
 *
 * Runs right after `rehype-raw`: the renderers in `rehype-components.ts` then
 * see plain attributes, and the children they keep (Popover, NowEntry, …) are
 * already normalised.
 */

/** The elements content writes by hand. Custom components are never in here. */
const HTML_ELEMENTS = new Set(
  (
    'a abbr address article aside b bdi bdo blockquote br button caption cite code col colgroup ' +
    'data dd del details dfn div dl dt em figcaption figure footer h1 h2 h3 h4 h5 h6 header hr i ' +
    'img ins kbd label li main mark nav ol p picture pre q s samp section small span strong sub ' +
    'summary sup table tbody td tfoot th thead time tr u ul var video audio source track wbr'
  ).split(' '),
)

/**
 * Bare words that are UnoCSS utility roots and *not* HTML attributes. A
 * hyphenated or digit-bearing name (`font-mono`, `op75`, `i-carbon-at`) needs
 * no list: real attributes with a hyphen are `aria-*`, `data-*` and two legacy
 * ones, excluded below. Words that are also HTML attributes (`hidden`,
 * `color`, `border`, `width`, `wrap`, …) are deliberately absent.
 */
const ATTRIBUTIFY_WORDS = new Set(
  (
    'flex grid text font bg m p mx my mt mb ml mr ms me px py pt pb pl pr ps pe w h gap op ' +
    'italic underline rounded shadow inline block relative absolute fixed sticky items justify ' +
    'leading tracking transition duration ease c cursor z top left right bottom overflow ' +
    'whitespace ws decoration list select'
  ).split(' '),
)

const HYPHENATED_HTML_ATTRIBUTES = new Set(['accept-charset', 'http-equiv'])

/** Is `name` (as written in the source) an attributify utility on a standard element? */
export function isAttributifyName(name: string): boolean {
  const lower = name.toLowerCase()
  if (lower === 'class' || lower === 'style') return false
  if (lower.startsWith('aria-') || lower.startsWith('data-')) return false
  if (HYPHENATED_HTML_ATTRIBUTES.has(lower)) return false
  if (lower.startsWith(':') || lower.startsWith('v-') || lower.startsWith('@')) return false
  if (!/^[a-z][\w:!%.-]*$/i.test(name)) return false
  return /[-\d!:]/.test(name) || ATTRIBUTIFY_WORDS.has(lower)
}

/** UnoCSS's attributify expansion of one attribute. */
export function attributifyClasses(name: string, value: string): string[] {
  const tokens = value.split(/\s+/).filter((token) => token && token !== ':')
  if (!tokens.length) return [name]
  return tokens.map((token) => {
    // `hover:op100` → variants `hover:`, body `op100`; a leading `!` after the
    // variants (important) stays with them, as in UnoCSS's `variantsRE`.
    let split = token.lastIndexOf(':') + 1
    if (token[split] === '!') split += 1
    const variants = token.slice(0, split)
    const body = token.slice(split)
    return !body || body === '~' ? `${variants}${name}` : `${variants}${name}-${body}`
  })
}

const elementRE = /<([a-z][\w-]*)(\s(?:"[^"]*"|'[^']*'|[^>"'])*)?\/?>/gi
const attributeRE = /([^\s"'=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g

/**
 * Every class the rehype pass would derive from the raw HTML in `code` — the
 * UnoCSS extractor for content files (`uno.config.ts`).
 */
export function attributifyClassesInHtml(code: string): Set<string> {
  const found = new Set<string>()
  for (const [, tag, attrs = ''] of code.matchAll(elementRE)) {
    if (!HTML_ELEMENTS.has(tag.toLowerCase())) continue
    for (const [, name, double, single, bare] of attrs.matchAll(attributeRE)) {
      if (!isAttributifyName(name)) continue
      for (const cls of attributifyClasses(name, double ?? single ?? bare ?? '')) found.add(cls)
    }
  }
  return found
}

/** `"['a', 'b']"` → `a,b`; `"'x'"` → `x`; anything else unchanged. */
export function vueLiteralToString(value: string): string {
  const trimmed = value.trim()
  const array = trimmed.match(/^\[([\s\S]*)\]$/)
  if (array) {
    return array[1]
      .split(',')
      .map((item) => item.trim().replace(/^(['"`])([\s\S]*)\1$/, '$2'))
      .filter(Boolean)
      .join(',')
  }
  const quoted = trimmed.match(/^(['"`])([\s\S]*)\1$/)
  return quoted ? quoted[2] : trimmed
}

function classList(props: Properties): string[] {
  const value: unknown = props.className
  if (Array.isArray(value)) return value.map(String)
  if (typeof value === 'string') return value.split(/\s+/).filter(Boolean)
  return []
}

function propertyValue(value: unknown): string {
  if (value === true || value == null) return ''
  if (Array.isArray(value)) return value.join(' ')
  return String(value)
}

function hasText(node: Element): boolean {
  return node.children.some(
    (child) =>
      (child.type === 'text' && child.value.trim() !== '') ||
      (child.type === 'element' && hasText(child)),
  )
}

const rehypeAttributify: Plugin<[], Root> = () => {
  return (tree) => {
    visit(tree, 'element', (node: Element) => {
      const props = (node.properties ||= {})

      if (!HTML_ELEMENTS.has(node.tagName)) {
        for (const key of Object.keys(props)) {
          const bare = key.startsWith('v-bind:')
            ? key.slice(7)
            : key.startsWith(':')
              ? key.slice(1)
              : undefined
          if (!bare) continue
          const value = vueLiteralToString(propertyValue(props[key]))
          delete props[key]
          if (!(bare in props)) props[bare] = value
        }
        return
      }

      const derived: string[] = []
      for (const key of Object.keys(props)) {
        if (!isAttributifyName(key)) continue
        derived.push(...attributifyClasses(key, propertyValue(props[key])))
        delete props[key]
      }
      if (derived.length) {
        const classes = classList(props)
        for (const cls of derived) if (!classes.includes(cls)) classes.push(cls)
        props.className = classes
      }

      if (
        classList(props).some((cls) => /^i-[\w:-]+$/.test(cls)) &&
        props.ariaHidden == null &&
        props.ariaLabel == null &&
        props.role == null &&
        !hasText(node)
      ) {
        props.ariaHidden = 'true'
      }
    })
  }
}

export default rehypeAttributify
