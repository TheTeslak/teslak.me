import { prefersReducedMotion } from './dom.ts'
import { isDismissKey } from './shortcuts.ts'

const ease = 'cubic-bezier(0.23, 1, 0.32, 1)'

function initActions(root: HTMLElement) {
  const pills = Array.from(root.querySelectorAll<HTMLElement>('.pill-button'))
  const triggers = root.querySelectorAll<HTMLAnchorElement>('[data-action-trigger]')
  const animations = new Set<Animation>()
  let active: HTMLAnchorElement | undefined

  function animate(element: HTMLElement, frames: Keyframe[], duration: number, delay = 0) {
    const animation = element.animate(frames, { duration, delay, easing: ease, fill: 'backwards' })
    animations.add(animation)
    animation.onfinish = () => animations.delete(animation)
  }

  // Read the current visual positions before cancelling a previous swap. A
  // second click can then pick up a moving neighbour exactly where it is.
  function swap(next?: HTMLAnchorElement, pointer = false) {
    const motion = pointer && !prefersReducedMotion()
    const before = new Map<HTMLElement, DOMRect>()
    const height = root.offsetHeight
    if (motion) {
      for (const pill of pills) {
        if (!pill.closest('[inert]')) before.set(pill, pill.getBoundingClientRect())
      }
    }
    for (const animation of animations) animation.cancel()
    animations.clear()

    active = next
    for (const trigger of triggers) {
      const open = trigger === next
      trigger.inert = open
      trigger.setAttribute('aria-expanded', String(open))
      const choices = document.getElementById(trigger.getAttribute('aria-controls')!)!
      choices.inert = !open
      if (open) choices.querySelector<HTMLElement>('.pill-button')?.focus({ preventScroll: true })
    }
    if (!motion) return

    const after = pills.map((pill) => pill.getBoundingClientRect())
    const newHeight = root.offsetHeight
    if (height !== newHeight)
      animate(root, [{ height: `${height}px` }, { height: `${newHeight}px` }], 220)
    let entering = 0
    pills.forEach((pill, index) => {
      const from = before.get(pill)
      if (!from) {
        if (!pill.closest('[inert]')) {
          const delay = [40, 75, 105][entering++] ?? 105
          animate(
            pill,
            [
              { opacity: 0, transform: 'scale(0.93)' },
              { opacity: 1, transform: 'none' },
            ],
            180,
            delay,
          )
        }
        return
      }
      const to = after[index]
      const dx = from.left - to.left + (from.width - to.width) / 2
      const dy = from.top - to.top + (from.height - to.height) / 2
      const translate = `${dx}px ${dy}px`
      if (pill.closest('[inert]')) {
        // Outgoing pills leave flex flow immediately, but fade in their old spot.
        animate(
          pill,
          [
            { translate, visibility: 'visible', opacity: 1, transform: 'none' },
            { translate, visibility: 'visible', opacity: 0, transform: 'scale(0.93)' },
          ],
          100,
        )
      } else if (dx || dy) {
        animate(pill, [{ translate }, { translate: 'none' }], 220)
      }
    })
  }

  for (const trigger of triggers) {
    // Keep the href for modified clicks and for readers without JavaScript.
    trigger.setAttribute('role', 'button')
    trigger.setAttribute('aria-expanded', 'false')
    trigger.addEventListener('keydown', (event) => {
      if (event.key !== ' ') return
      event.preventDefault()
      if (!event.repeat) trigger.click()
    })
    trigger.addEventListener('click', (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
      event.preventDefault()
      swap(trigger, event.detail > 0)
    })
  }

  document.addEventListener('click', (event) => {
    if (active && !event.composedPath().includes(root)) swap(undefined, event.detail > 0)
  })
  document.addEventListener('keydown', (event) => {
    if (!active || !isDismissKey(event)) return
    const restore = root.contains(document.activeElement) ? active : undefined
    event.preventDefault()
    swap()
    restore?.focus({ preventScroll: true })
  })
}

document.querySelectorAll<HTMLElement>('.article-actions').forEach(initActions)
