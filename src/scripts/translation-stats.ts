// Locale switcher behaviour for <TranslationStats /> (rendered at build time
// by src/markdown/components/translation-stats.ts).
//
// The rows are plain links to the same page in another locale, so they
// navigate without JavaScript. This module adds on top:
//   - the `site-locale` cookie is written before navigating, so the edge
//     redirect and the root page honour the explicit choice;
//   - the current query and hash ride along;
//   - where colour emoji work but flag emoji do not (Windows), `flag-fallback`
//     on <html> switches the greeting flags to the Twemoji font. The flags are
//     only visible while a row is hovered, so this does not need to run
//     before first paint.
import { isSupportedLocale } from '../locales/config.ts'
import { setLocaleCookie } from '../utils/locale-cookie.ts'
import { onMarkup } from './markup.ts'

const FLAG_FALLBACK_CLASS = 'flag-fallback'
const FLAG_FALLBACK_KEY = 'flag-fallback'

// Based on country-flag-emoji-polyfill (MIT): a colour glyph
// renders the same pixel in white and in black; a text glyph follows fillStyle.
function needsFlagFont(): boolean {
  try {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) return false
    context.textBaseline = 'top'
    context.font =
      '100px "Twemoji Mozilla", "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji", sans-serif'
    context.scale(0.01, 0.01)
    const supportsColorEmoji = (value: string) => {
      const render = (color: string) => {
        context.clearRect(0, 0, 100, 100)
        context.fillStyle = color
        context.fillText(value, 0, 0)
        return Array.from(context.getImageData(0, 0, 1, 1).data).join(',')
      }
      const white = render('#fff')
      const black = render('#000')
      return black === white && !black.startsWith('0,0,0,')
    }
    return supportsColorEmoji('😊') && !supportsColorEmoji('🇨🇭')
  } catch {
    // Canvas can be unavailable or restricted; keep the system rendering.
    return false
  }
}

let flagFallback: boolean | undefined

function readFlagFallback(): boolean {
  if (flagFallback !== undefined) return flagFallback
  try {
    const stored = sessionStorage.getItem(FLAG_FALLBACK_KEY)
    if (stored === '1' || stored === '0') return (flagFallback = stored === '1')
  } catch {}
  flagFallback = needsFlagFont()
  try {
    sessionStorage.setItem(FLAG_FALLBACK_KEY, flagFallback ? '1' : '0')
  } catch {}
  return flagFallback
}

// The probe runs once per session (sessionStorage); the class is per page.
onMarkup((root) => {
  if (root.querySelector('[data-translation-stats]'))
    document.documentElement.classList.toggle(FLAG_FALLBACK_CLASS, readFlagFallback())
})

// Capture phase: the link's href is updated before anything else reads it.
document.addEventListener(
  'click',
  (event) => {
    const target = event.target instanceof Element ? event.target : null
    const link = target?.closest<HTMLAnchorElement>('a[data-locale-switch]')
    const locale = link?.dataset.localeSwitch
    if (!link || !locale || !isSupportedLocale(locale)) return
    setLocaleCookie(locale)
    const { search, hash } = window.location
    const url = new URL(link.href)
    if (url.search !== search || url.hash !== hash) {
      url.search = search
      url.hash = hash
      link.href = url.href
    }
  },
  { capture: true },
)
