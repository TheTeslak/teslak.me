/**
 * The one Pagefind instance of a page, loaded on the first call: the search
 * field (search-sub-nav.ts) and the 404 page (not-found.ts) use it.
 */
import type { Pagefind } from '../search/engine.ts'
import { PAGEFIND_OPTIONS } from '../search/engine.ts'

/** Written by scripts/search-index.ts after the bundle, so the bundler must not resolve it. */
const PAGEFIND_URL = '/pagefind/pagefind.js'

let pagefindPromise: Promise<Pagefind> | undefined
export function loadPagefind(): Promise<Pagefind> {
  pagefindPromise ??= (async () => {
    const pagefind = (await import(/* @vite-ignore */ PAGEFIND_URL)) as Pagefind
    await pagefind.options(PAGEFIND_OPTIONS)
    await pagefind.init()
    return pagefind
  })()
  return pagefindPromise
}

/**
 * A page left open across a deploy holds a list of index files that are gone.
 * Starting over on the next attempt reads the current list.
 */
export async function resetPagefind() {
  const failed = pagefindPromise
  pagefindPromise = undefined
  await failed?.then((pagefind) => pagefind.destroy()).catch(() => {})
}
