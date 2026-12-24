/* Theme state and the single owner of theme View Transitions.

   Storage: key `vueuse-color-scheme`, values `light | dark | auto` — keep the
   pre-paint bootstrap (`THEME_BOOTSTRAP` in `src/utils/inline-sources.ts`)
   in sync with both. A manual toggle writes `light` or `dark`, never `auto`,
   even when the choice matches the system: stored as `auto`, a later OS switch
   would silently flip a manual choice.

   Transitions: exactly one runs at a time. Rapid toggles coalesce into the
   latest desired state; a system or other-tab change while one runs updates
   the target and skips the running one. While a transition is in flight,
   `html[data-theme-transition="dark|light"]` is set (all root view-transition
   CSS is scoped to it, so cross-document navigations are unaffected) and
   `theme:transition-start` / `theme:transition-end` are dispatched on
   `document` with `detail.dark` = the target. */

import { DISABLE_TRANSITIONS_CSS } from '../utils/inline-sources.ts'

type Mode = 'light' | 'dark' | 'auto'

export interface ThemeTransitionDetail {
  dark: boolean
}

const STORAGE_KEY = 'vueuse-color-scheme'
const TOGGLE_SELECTOR = '[data-theme-toggle]'

const systemDark = window.matchMedia('(prefers-color-scheme: dark)')

function parseMode(value: string | null): Mode {
  return value === 'light' || value === 'dark' ? value : 'auto'
}

function readStoredMode(): Mode {
  try {
    return parseMode(localStorage.getItem(STORAGE_KEY))
  } catch {
    return 'auto'
  }
}

// In memory as well as in storage, so toggling still works when storage is
// blocked.
let mode: Mode = readStoredMode()

export function isDark() {
  return mode === 'dark' || (mode === 'auto' && systemDark.matches)
}

let transitionTarget: boolean | undefined

function paint() {
  const root = document.documentElement
  const dark = isDark()
  if (root.classList.contains('dark') !== dark) {
    const style = document.createElement('style')
    style.textContent = DISABLE_TRANSITIONS_CSS
    document.head.appendChild(style)
    root.classList.toggle('dark', dark)
    // Force a style recalculation before the override goes away.
    void window.getComputedStyle(style).opacity
    style.remove()
  }
  if (transitionTarget !== undefined)
    root.dataset.themeTransition = transitionTarget ? 'dark' : 'light'
  document.querySelectorAll(TOGGLE_SELECTOR).forEach((button) => {
    button.setAttribute('aria-pressed', String(dark))
  })
}

/* ---- Transition owner ---- */

let activeTransition: ViewTransition | undefined
let desiredDark: boolean | undefined
let running = false
let origin = { x: 0, y: 0 }

const tick = () => Promise.resolve()

function applyTheme(dark: boolean) {
  mode = dark ? 'dark' : 'light'
  try {
    localStorage.setItem(STORAGE_KEY, mode)
  } catch {}
  paint()
}

/** A change that did not come from the toggle: the system preference while
 *  in `auto`, or another tab. It must not leave a running transition stale. */
function onExternalChange(nextMode: Mode) {
  const wasDark = isDark()
  mode = nextMode
  paint()
  const dark = isDark()
  if (running && dark !== wasDark) {
    desiredDark = dark
    activeTransition?.skipTransition()
  }
}

function dispatch(name: 'theme:transition-start' | 'theme:transition-end', dark: boolean) {
  document.dispatchEvent(new CustomEvent<ThemeTransitionDetail>(name, { detail: { dark } }))
}

async function runTransitions() {
  running = true
  try {
    // desiredDark can change while asynchronous transitions are running.
    // eslint-disable-next-line no-unmodified-loop-condition
    while (desiredDark !== undefined && desiredDark !== isDark()) {
      const target = desiredDark
      const start = document.startViewTransition?.bind(document)
      if (!start || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        applyTheme(target)
        await tick()
        continue
      }

      const { x, y } = origin
      const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
      const root = document.documentElement
      transitionTarget = target
      root.dataset.themeTransition = target ? 'dark' : 'light'
      dispatch('theme:transition-start', target)
      try {
        // Let decorative canvases pause before the old view is captured.
        await tick()
        if (desiredDark !== target) continue
        const transition = start(async () => {
          // A skipped transition can still run its update callback.
          if (desiredDark === target) applyTheme(target)
          await tick()
        })
        activeTransition = transition
        try {
          await transition.ready
          const circles = [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`]
          root.animate(
            { clipPath: target ? circles.reverse() : circles },
            {
              duration: 400,
              easing: target ? 'cubic-bezier(0.2, 0.8, 0.2, 1)' : 'ease-in-out',
              fill: 'forwards',
              pseudoElement: target ? '::view-transition-old(root)' : '::view-transition-new(root)',
            },
          )
        } catch (error) {
          if (!(error instanceof DOMException && error.name === 'AbortError'))
            console.error('Unable to animate theme change', error)
        }
        await transition.finished.catch(() => {})
      } catch (error) {
        console.error('Unable to start theme change', error)
        if (desiredDark === target) applyTheme(target)
      } finally {
        activeTransition = undefined
        transitionTarget = undefined
        delete root.dataset.themeTransition
        dispatch('theme:transition-end', target)
      }
    }
  } finally {
    running = false
    desiredDark = undefined
  }
}

export function toggleDark(event: MouseEvent, button: HTMLElement) {
  // Keyboard activation (detail 0) has no meaningful pointer position.
  const bounds = event.detail === 0 ? button.getBoundingClientRect() : undefined
  origin = {
    x: bounds ? bounds.left + bounds.width / 2 : event.clientX,
    y: bounds ? bounds.top + bounds.height / 2 : event.clientY,
  }
  desiredDark = !(desiredDark ?? isDark())
  if (running) activeTransition?.skipTransition()
  else void runTransitions()
}

/* ---- Wiring: module scope runs once per page load. ---- */

document.addEventListener('click', (event) => {
  const button = (event.target as Element | null)?.closest?.<HTMLElement>(TOGGLE_SELECTOR)
  if (button) toggleDark(event, button)
})

// Acts only in `auto`; a manual choice is unaffected by an OS switch.
systemDark.addEventListener('change', () => {
  if (mode === 'auto') onExternalChange(mode)
})

window.addEventListener('storage', (event) => {
  if (event.key === STORAGE_KEY || event.key === null) onExternalChange(readStoredMode())
})

// A page restored from the back/forward cache missed any toggle made on the
// pages visited since (`storage` only reaches other documents).
window.addEventListener('pageshow', (event) => {
  if (event.persisted) onExternalChange(readStoredMode())
})

paint()
