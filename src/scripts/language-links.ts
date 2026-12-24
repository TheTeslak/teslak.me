/**
 * Aims both language switches (LanguageSelector.astro, MobileMenu.astro) at
 * another address than the page they were rendered for: the 404 page and a
 * compound article show one address while the file served was another.
 */
import { isSupportedLocale } from '../locales/config.ts'
import { setPathLocale } from '../utils/locale-paths.ts'

export function aimLanguageLinks(path: string) {
  document.querySelectorAll<HTMLElement>('[data-current-path]').forEach((button) => {
    button.dataset.currentPath = path
  })
  document.querySelectorAll<HTMLAnchorElement>('a[data-mobile-lang]').forEach((chip) => {
    const lang = chip.dataset.mobileLang || ''
    if (isSupportedLocale(lang)) chip.href = setPathLocale(path, lang)
  })
}
