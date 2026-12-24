/**
 * Puts the drifting specks (src/components/art/orbit.ts) behind the "Back to
 * all" button. Loaded a screen before the button comes into view: only those
 * who read to the end download them.
 */
import { requireElements } from './dom.ts'

async function mountArt(root: HTMLElement, button: HTMLElement) {
  const { ArtOrbit } = await import('../components/art/orbit.ts')
  if (!customElements.get('art-orbit')) customElements.define('art-orbit', ArtOrbit)
  const art = new ArtOrbit()
  art.button = button
  root.prepend(art)
}

document.querySelectorAll<HTMLElement>('[data-back-to-all]').forEach((root) => {
  const { button } = requireElements(root, 'back-to-all', { button: '[data-back-to-all-link]' })
  const nearby = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) return
      nearby.disconnect()
      // Decoration: without it the button still works.
      mountArt(root, button).catch(() => {})
    },
    { rootMargin: '100% 0px' },
  )
  nearby.observe(root)
})
