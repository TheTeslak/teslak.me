/**
 * Behaviour for markup that joins the page after load. Only a compound article
 * does that (compound.ts): the other parts arrive once the page is up and need
 * what the server-rendered part already has. Also the naming contract of the
 * joined parts, for scripts that turn an element into an address.
 */

type Setup = (root: ParentNode) => void
const setups: Setup[] = []

/** Runs `setup` on the document now and on every piece of markup added later. */
export function onMarkup(setup: Setup) {
  setup(document)
  setups.push(setup)
}

export function announceMarkup(root: ParentNode) {
  setups.forEach((setup) => setup(root))
}

/** Two parts may both have `#sources`, so a part joined to another's page has its ids prefixed. */
export const joinedId = (part: string, id: string) => `${part}--${id}`

/** Path and hash of an element as the reader can share them, whichever page it was joined to. */
export function publicAddress(element: Element) {
  const part = element.closest<HTMLElement>('[data-part]')
  if (!part) return `${location.pathname}#${element.id}`
  const { part: slug = '', path } = part.dataset
  const id = 'joined' in part.dataset ? element.id.slice(joinedId(slug, '').length) : element.id
  return `${path}#${id}`
}
