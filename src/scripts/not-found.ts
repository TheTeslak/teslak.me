/**
 * The 404 page (NotFound.astro). The prerendered page knows only its own path
 * (`/ru/404`); the reader is at `/ru/missing`. So the language links are aimed
 * at that address, and of the pages the server listed, hidden, the ones it
 * resembles are shown: by spelling, then by their text, then the section.
 */
import { supportedLocales } from '../locales/config.ts'
import { addressParts, closest, mentions, searchableWords } from '../search/closest.ts'
import { searchSite } from '../search/engine.ts'
import { requireElements } from './dom.ts'
import { aimLanguageLinks } from './language-links.ts'
import { loadPagefind } from './pagefind.ts'

async function pagesMentioning(asked: string) {
  const query = searchableWords(asked)
  if (!query.length) return []
  const hits = await searchSite(await loadPagefind(), query.join(' '))
  return hits
    .map((hit) => hit.page)
    .filter((page) => mentions(`${page.meta.title} ${page.raw_content}`, query))
    .slice(0, 3)
    .map((page) => page.url)
}

async function mountArt(code: HTMLElement) {
  const { ArtNumerals } = await import('../components/art/numerals.ts')
  if (!customElements.get('art-numerals')) customElements.define('art-numerals', ArtNumerals)
  code.append(new ArtNumerals())
}

async function init(root: HTMLElement) {
  const { code, suggestions, list } = requireElements(root, 'not-found', {
    code: '[data-not-found-code]',
    suggestions: '[data-not-found-suggestions]',
    list: '[data-not-found-list]',
  })
  // Decoration: the number is there as text.
  mountArt(code).catch(() => {})

  const path = window.location.pathname
  aimLanguageLinks(path)

  const candidates = [...list.querySelectorAll<HTMLElement>('[data-names]')].map((item) => ({
    item,
    href: item.querySelector('a')?.getAttribute('href'),
    names: JSON.parse(item.dataset.names!) as string[],
  }))
  const [asked, ...parents] = addressParts(path, supportedLocales)
  if (!asked) return

  let found = closest(asked, candidates)
  if (!found.length) {
    // Without the index the page is a plain 404.
    const urls = await pagesMentioning(asked).catch(() => [])
    found = urls.flatMap((url) => candidates.find(({ href }) => href === url) ?? [])
  }
  if (!found.length) found = parents.flatMap((parent) => closest(parent, candidates)).slice(0, 1)
  if (!found.length) return
  for (const { item } of found) {
    item.hidden = false
    list.append(item)
  }
  suggestions.hidden = false
}

document.querySelectorAll<HTMLElement>('[data-not-found]').forEach((root) => void init(root))
