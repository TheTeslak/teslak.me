/**
 * `orbit`: the specks behind the "Back to all" button (BackToAll.astro). They
 * drift up and part around the button; while it is hovered or focused the
 * stream quickens and reaches higher, and some of the specks circle in rings.
 * Not one of the reader's background styles, so index.ts does not list it.
 */
import { appendCanvas, ArtElement, initCanvas } from './base.ts'

const COUNT = 760
/** The width, in px, from which every speck is used; narrower footers get a share. */
const FULL_WIDTH = 1000
/** How far below the button's centre the rings turn, in px. */
const RING_DROP = 22
const RING_TILTS = [-0.13, 0.17, -0.05]
/** Seconds to wake and to settle (time constants): quick to answer, slow to let go. */
const WAKE = 0.32
const SETTLE = 0.75

interface Speck {
  /** Position in the stream: `x` across, `y` up from the bottom, as shares of the canvas. */
  x: number
  y: number
  depth: number
  /** Shown once the visible share passes this, so specks fade in one by one. */
  rank: number
  /** Joins a ring when awake. */
  ring: number | undefined
  delay: number
  phase: number
  spread: number
  turn: number
}

const random = (min: number, max: number) => min + Math.random() * (max - min)
const mix = (from: number, to: number, share: number) => from + (to - from) * share
function smoothstep(from: number, to: number, value: number) {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

function createSpeck(_: unknown, index: number): Speck {
  const ring = index % 3
  return {
    x: random(-0.1, 1.1),
    y: Math.random(),
    depth: random(0.3, 1),
    rank: index / COUNT,
    ring: index % 5 < 2 ? ring : undefined,
    delay: Math.random() / 2,
    phase: random(0, Math.PI * 2),
    spread: random(-7, 7) + ring * 34,
    turn: random(0.75, 1.15) * (1.5 - ring * 0.3),
  }
}

export class ArtOrbit extends ArtElement {
  /** The button the stream reacts to; set before the element is connected. */
  button: HTMLElement | undefined
  #canvas: HTMLCanvasElement | null = null
  #ctx: CanvasRenderingContext2D | null = null
  #specks: Speck[] = []
  #width = 0
  #height = 0
  #centre = { x: 0, y: 0, half: 0 }
  #awake = false
  /** 0 at rest, 1 awake; follows `#awake`. */
  #energy = 0

  protected mount(signal: AbortSignal) {
    const { button } = this
    if (!button) throw new Error('[art-orbit] no button')
    this.#canvas = appendCanvas(this)
    this.#specks = Array.from({ length: COUNT }, createSpeck)
    this.resize()

    // The way in for a mouse, a finger and the keyboard; a touch leaves on release.
    const wake = () => (this.#awake = true)
    const settle = () => (this.#awake = false)
    button.addEventListener('pointerenter', wake, { signal })
    button.addEventListener('pointerleave', settle, { signal })
    button.addEventListener('focus', () => button.matches(':focus-visible') && wake(), { signal })
    button.addEventListener('blur', settle, { signal })
    // Restored from the back/forward cache, the page would still be awake.
    window.addEventListener('pagehide', settle, { signal })

    // The theme sets the colour, read on every frame; a still picture needs a redraw.
    const theme = new MutationObserver(() => this.reducedMotion && this.#draw())
    theme.observe(document.documentElement, { attributeFilter: ['class'] })

    // Off screen there is nothing to animate.
    this.finished = true
    const view = new IntersectionObserver(([entry]) => {
      this.finished = !entry.isIntersecting
      this.syncMotion()
    })
    view.observe(this)
    signal.addEventListener('abort', () => {
      theme.disconnect()
      view.disconnect()
    })
  }

  protected resize() {
    const box = this.getBoundingClientRect()
    const button = this.button!.getBoundingClientRect()
    this.#width = box.width
    this.#height = box.height
    this.#centre = {
      x: button.left + button.width / 2 - box.left,
      y: button.top + button.height / 2 - box.top,
      half: button.width / 2,
    }
    this.#ctx = initCanvas(this.#canvas!, box.width, box.height)
    this.#draw()
  }

  protected renderStatic() {
    this.#energy = 0
    this.#draw()
  }

  protected frame(delta: number) {
    const seconds = Math.min(delta, 50) / 1000
    const target = this.#awake ? 1 : 0
    const pace = target > this.#energy ? WAKE : SETTLE
    this.#energy += (target - this.#energy) * (1 - Math.exp(-seconds / pace))
    for (const speck of this.#specks) {
      speck.y += ((13 + 30 * speck.depth) * (1 + 2.6 * this.#energy) * seconds) / this.#height
      if (speck.y > 1) {
        speck.y -= 1
        speck.x = random(-0.1, 1.1)
      }
      speck.phase += speck.turn * seconds * mix(0.5, 1.5, this.#energy)
    }
    this.#draw()
  }

  protected dispose() {
    this.#canvas = null
    this.#ctx = null
    this.#specks = []
  }

  #draw() {
    const ctx = this.#ctx!
    const width = this.#width
    const height = this.#height
    const energy = this.#energy
    const { x: centreX, y: centreY, half } = this.#centre
    const dark = document.documentElement.classList.contains('dark')
    const strength = dark ? 0.85 : 0.75
    const colour = (alpha: number) =>
      `rgba(${dark ? '225, 225, 230' : '70, 70, 78'}, ${(alpha * strength).toFixed(3)})`

    ctx.clearRect(0, 0, width, height)
    this.#drawGlow(ctx, colour)

    const reach = height * mix(0.45, 0.9, energy)
    const share = Math.min(1, width / FULL_WIDTH) * mix(0.6, 1, energy)
    // The rings shrink to fit a phone.
    const fit = Math.min(1, (width / 2 - 12) / (half + 125))

    for (const speck of this.#specks) {
      const shown = smoothstep(speck.rank - 0.08, speck.rank + 0.02, share)
      if (!shown) continue
      const rise = speck.y * height
      let x = speck.x * width
      let y = height - rise

      // Drawn in from the sides level with the button, then parted by it.
      const near = Math.exp(-(((y - centreY) / 120) ** 2))
      x = mix(x, centreX + (x - centreX) * 0.62, near * mix(0.35, 0.8, energy))
      const dx = (x - centreX) / (half + 26)
      const dy = (y - centreY) / 44
      const distance = dx * dx + dy * dy
      if (distance < 1.6) x += Math.sign(dx || 1) * (1.6 - distance) * 34

      let alpha =
        shown *
        smoothstep(0, 26, rise) *
        (1 - smoothstep(reach * 0.35, reach, rise)) *
        (0.35 + 0.6 * speck.depth)
      let radius = 0.5 + 1.1 * speck.depth

      const caught =
        speck.ring === undefined ? 0 : smoothstep(speck.delay, 0.5 + speck.delay, energy)
      if (speck.ring !== undefined && caught) {
        const tilt = RING_TILTS[speck.ring]
        const along = Math.cos(speck.phase) * (half + 40 + speck.spread) * fit
        const across = Math.sin(speck.phase) * (30 + speck.spread * 0.42 + speck.ring * 5)
        // The near side of a ring is bigger and brighter than the far one.
        const front = (Math.sin(speck.phase) + 1) / 2
        x = mix(x, centreX + along * Math.cos(tilt) - across * Math.sin(tilt), caught)
        y = mix(y, centreY + RING_DROP + along * Math.sin(tilt) + across * Math.cos(tilt), caught)
        alpha = mix(alpha, mix(0.3, 0.95, front) * shown, caught)
        radius = mix(radius, mix(0.6, 1.6, front), caught)
      }
      if (alpha < 0.01) continue
      ctx.fillStyle = colour(alpha)
      ctx.beginPath()
      ctx.arc(x, y, radius, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  /** The light at the bottom edge, a flattened half circle that grows with the energy. */
  #drawGlow(ctx: CanvasRenderingContext2D, colour: (alpha: number) => string) {
    const radius = this.#height * mix(0.34, 0.85, this.#energy)
    const spread = this.#width * mix(0.62, 0.8, this.#energy)
    const alpha = mix(0.09, 0.16, this.#energy)
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, radius)
    gradient.addColorStop(0, colour(alpha))
    gradient.addColorStop(0.45, colour(alpha * 0.42))
    gradient.addColorStop(1, colour(0))
    ctx.save()
    ctx.translate(this.#centre.x, this.#height)
    ctx.scale(spread / radius, 1)
    ctx.fillStyle = gradient
    ctx.fillRect(-radius, -radius, radius * 2, radius)
    ctx.restore()
  }
}
