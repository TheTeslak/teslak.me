/**
 * `<site-logo>`: the lightning mark draws itself once, then replays on
 * request.
 *
 * - The stroke is `pathLength="1"`, so one WAAPI animation of
 *   `stroke-dashoffset` 0 → 1 → 0 over 1200 ms undraws and redraws it.
 * - It draws once per visit. Every navigation loads a new document, so a page
 *   reached from another page of this site (not a reload) starts drawn
 *   instead.
 * - `replay()` never restarts a running animation, and does nothing under
 *   reduced motion; turning reduced motion on cancels a running one. CSS
 *   shows the full mark under reduced motion and in print.
 *
 * The header controller (NavBar.astro) calls `replay()` on mouse or pen
 * hover and on keyboard focus of the logo link.
 */

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
let drawnThisLoad = false

/** A reload or an arrival from elsewhere, not a step between this site's pages. */
function isNewVisit() {
  const navigation = performance.getEntriesByType('navigation')[0] as
    PerformanceNavigationTiming | undefined
  if (navigation?.type === 'reload') return true
  try {
    return new URL(document.referrer).origin !== location.origin
  } catch {
    return true
  }
}

export class SiteLogo extends HTMLElement {
  private animation?: Animation
  private onMotionChange = () => {
    if (reducedMotion.matches) this.stop()
  }

  connectedCallback() {
    reducedMotion.addEventListener('change', this.onMotionChange)
    if (drawnThisLoad) return
    drawnThisLoad = true
    if (isNewVisit()) this.replay()
  }

  disconnectedCallback() {
    reducedMotion.removeEventListener('change', this.onMotionChange)
    this.stop()
  }

  replay() {
    const path = this.querySelector<SVGPathElement>('.path1')
    if (!path || reducedMotion.matches || this.animation?.playState === 'running') return
    this.stop()
    const current = path.animate(
      [
        { strokeDashoffset: '0', offset: 0, easing: 'ease-in' },
        { strokeDashoffset: '1', offset: 0.5, easing: 'ease-out' },
        { strokeDashoffset: '0', offset: 1 },
      ],
      { duration: 1200, easing: 'linear', iterations: 1 },
    )
    this.animation = current
    current.onfinish = () => {
      if (this.animation === current) this.animation = undefined
    }
  }

  private stop() {
    this.animation?.cancel()
    this.animation = undefined
  }
}

if (!customElements.get('site-logo')) customElements.define('site-logo', SiteLogo)
