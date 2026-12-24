/* Global shortcuts: ←/→ between the main sections, ↑/↓ cycle the background art, F5 resets it.
   preventDefault() is only called when a shortcut actually applies, so
   arrow keys keep scrolling articles and F5 keeps refreshing pages
   without art. Whether a shortcut may
   fire at all (modal, IME, modifiers, focus) is `shortcuts.ts`'s call. */
import { ART_READY, cycleArt, resetArt } from './art-router'
import { mayFireShortcut } from './shortcuts'

const navSuffixes = ['', '/notes', '/projects', '/photos']

function findNavIndex(): { idx: number; navPaths: string[] } {
  const locale = document.documentElement.lang.split('-')[0] || 'en'
  const navPaths = navSuffixes.map((s) => `/${locale}${s}`)
  const path = window.location.pathname.replace(/\/$/, '') || '/'
  return { idx: navPaths.indexOf(path), navPaths }
}

function handleGlobalKeydown(e: KeyboardEvent) {
  // Alt+← is the browser's Back; modified keys always belong to the browser.
  // F5 resets art even with focus in a text field.
  if (e.key === 'F5') {
    if (!mayFireShortcut(e) || !document.querySelector(ART_READY)) return
    e.preventDefault()
    resetArt()
    return
  }

  // Typing in the open search field is left alone; there is no other search
  // guard, so with focus elsewhere ←/→ still navigate.
  if (!mayFireShortcut(e, { focus: 'outside-text' })) return

  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    const { idx, navPaths } = findNavIndex()
    if (idx === -1) return
    e.preventDefault()
    const next =
      e.key === 'ArrowRight'
        ? (idx + 1) % navPaths.length
        : (idx - 1 + navPaths.length) % navPaths.length
    location.assign(navPaths[next])
  } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    // Only cycle when the page's art container has mounted (it mounts once
    // the browser goes idle; until then the keys just scroll).
    if (!document.querySelector(ART_READY)) return
    e.preventDefault()
    cycleArt(e.key === 'ArrowDown' ? 'down' : 'up')
  }
}

document.addEventListener('keydown', handleGlobalKeydown)
