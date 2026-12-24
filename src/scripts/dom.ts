/**
 * The contract between a server-rendered template and the script that drives
 * it, checked once at start-up: every element the script needs, of the type
 * it needs, and the JSON the template hands over. A renamed `data-` attribute
 * then fails with one error naming everything missing, instead of a
 * `TypeError` on `null` at the first click. Also the reader's motion
 * preference, for the scripts that scroll or animate.
 */

type Constructor<E extends Element> = abstract new (...args: never[]) => E

/** A selector, or a selector and the element class it must match. */
type Wanted = string | readonly [string, Constructor<Element>]

type Found<W> = W extends readonly [string, Constructor<infer E>] ? E : HTMLElement

/** Every element in `wanted`, found under `root`; throws listing all that are not. */
export function requireElements<const S extends Record<string, Wanted>>(
  root: ParentNode,
  owner: string,
  wanted: S,
): { [K in keyof S]: Found<S[K]> } {
  const found: Record<string, Element> = {}
  const missing: string[] = []
  for (const [name, spec] of Object.entries(wanted)) {
    const [selector, type] = typeof spec === 'string' ? [spec, undefined] : spec
    const element = root.querySelector(selector)
    if (!element) missing.push(selector)
    else if (type && !(element instanceof type)) missing.push(`${selector} as ${type.name}`)
    else found[name] = element
  }
  if (missing.length) throw new Error(`[${owner}] the markup is missing ${missing.join(', ')}`)
  return found as { [K in keyof S]: Found<S[K]> }
}

/** A JSON object from `data-<name>`, with every key in `keys` a string. */
export function requireJson<const K extends string>(
  element: HTMLElement,
  owner: string,
  name: string,
  keys: readonly K[],
): Record<K, string> {
  let value: unknown
  try {
    value = JSON.parse(element.dataset[name] ?? '')
  } catch {
    throw new Error(`[${owner}] data-${name} is not JSON`)
  }
  const record = (value ?? {}) as Record<string, unknown>
  const missing = keys.filter((key) => typeof record[key] !== 'string')
  if (missing.length) throw new Error(`[${owner}] data-${name} lacks ${missing.join(', ')}`)
  return record as Record<K, string>
}

/** Ask at each interaction, not once at load: the preference can change while the page is open. */
export const prefersReducedMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** `behavior` for a scroll the reader asked for. */
export const scrollBehavior = (): ScrollBehavior => (prefersReducedMotion() ? 'instant' : 'smooth')
