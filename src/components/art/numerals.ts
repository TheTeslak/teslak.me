/**
 * `numerals`: the 404 page's number, made of the specks that drift behind the
 * "Back to all" button (orbit.ts). They gather into the parent's text, a few
 * keep coming loose and floating up, and they part around the pointer. Not one
 * of the reader's background styles, so index.ts does not list it.
 */
import { appendCanvas, ArtElement, initCanvas } from './base.ts'

/** Specks across one font size, and the closest they may stand, in px, on a phone. */
const GRAIN = 68
const MIN_STEP = 2.4
/** The share that keeps coming loose. */
const LOOSE = 0.12
/** Seconds the number has to form before any of them leave. */
const FORMING = 1.6
/** How far around the pointer specks give way, in shares of the font size. */
const REACH = 0.24
/** Pull home, push from the pointer and damping, per second. */
const PULL = 26
const PUSH = 34
const DRAG = 7.5
const ALPHAS = [0.4, 0.6, 0.8, 0.95]

interface Speck {
  homeX: number
  homeY: number
  x: number
  y: number
  speedX: number
  speedY: number
  radius: number
  /** Index in `ALPHAS`. */
  shade: number
  /** Seconds before it starts for home. */
  delay: number
  phase: number
  /** Seconds one flight takes, for the loose ones. */
  flight: number | undefined
}

const random = (min: number, max: number) => min + Math.random() * (max - min)

export class ArtNumerals extends ArtElement {
  #canvas: HTMLCanvasElement | null = null
  #ctx: CanvasRenderingContext2D | null = null
  #specks: Speck[] = []
  #width = 0
  #height = 0
  #size = 0
  #time = 0
  #pointer: { x: number; y: number } | undefined

  protected async mount(signal: AbortSignal) {
    const text = this.parentElement!
    // Sampled before the font arrives, the specks would form another one's shapes.
    await document.fonts.load(getComputedStyle(text).font, text.textContent)
    if (signal.aborted) return
    this.#canvas = appendCanvas(this)
    this.resize()
    if (!this.reducedMotion) this.#scatter()

    const follow = (event: PointerEvent) => {
      const box = this.getBoundingClientRect()
      this.#pointer = { x: event.clientX - box.left, y: event.clientY - box.top }
    }
    const release = () => (this.#pointer = undefined)
    window.addEventListener('pointermove', follow, { signal, passive: true })
    window.addEventListener('pointerdown', follow, { signal, passive: true })
    // A finger that lifts or starts a scroll leaves nothing under it.
    window.addEventListener('pointerup', (event) => event.pointerType !== 'mouse' && release(), {
      signal,
    })
    window.addEventListener('pointercancel', release, { signal })
    document.documentElement.addEventListener('pointerleave', release, { signal })
    window.addEventListener('pagehide', release, { signal })

    // The theme sets the colour, read on every frame; a still picture needs a redraw.
    const theme = new MutationObserver(() => this.reducedMotion && this.#draw())
    theme.observe(document.documentElement, { attributeFilter: ['class'] })
    // Off screen there is nothing to animate.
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
    this.#width = box.width
    this.#height = box.height
    this.#ctx = initCanvas(this.#canvas!, box.width, box.height)
    this.#specks = this.#sample()
    this.#draw()
  }

  protected renderStatic() {
    for (const speck of this.#specks) {
      speck.x = speck.homeX
      speck.y = speck.homeY
      speck.speedX = speck.speedY = speck.delay = 0
    }
    this.#draw()
  }

  /** One speck per grid cell the text covers, the text set exactly where the DOM has it. */
  #sample(): Speck[] {
    const parent = this.parentElement!
    const style = getComputedStyle(parent)
    const label = parent.querySelector('span')!
    const box = this.getBoundingClientRect()
    const place = label.getBoundingClientRect()
    this.#size = Number.parseFloat(style.fontSize)

    const stencil = document.createElement('canvas')
    stencil.width = Math.ceil(this.#width)
    stencil.height = Math.ceil(this.#height)
    const ctx = stencil.getContext('2d', { willReadFrequently: true })!
    ctx.font = style.font
    ctx.letterSpacing = style.letterSpacing
    const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = ctx.measureText('0')
    // An inline box is as tall as the font, whatever the line height.
    const baseline = place.top - box.top + (place.height - up - down) / 2 + up
    ctx.fillText(label.textContent, place.left - box.left, baseline)
    const { data } = ctx.getImageData(0, 0, stencil.width, stencil.height)

    const step = Math.max(MIN_STEP, this.#size / GRAIN)
    const specks: Speck[] = []
    for (let row = step / 2; row < stencil.height; row += step)
      for (let column = step / 2; column < stencil.width; column += step) {
        const x = column + random(-0.38, 0.38) * step
        const y = row + random(-0.38, 0.38) * step
        const alpha = data[(Math.floor(y) * stencil.width + Math.floor(x)) * 4 + 3]
        if (!(alpha > 127)) continue
        specks.push({
          homeX: x,
          homeY: y,
          x,
          y,
          speedX: 0,
          speedY: 0,
          radius: step * random(0.24, 0.46),
          shade: Math.floor(Math.random() * ALPHAS.length),
          delay: 0,
          phase: random(0, Math.PI * 2),
          flight: Math.random() < LOOSE ? random(5, 11) : undefined,
        })
      }
    // Shade by shade, so a frame sets the colour four times, not once per speck.
    return specks.sort((a, b) => a.shade - b.shade)
  }

  /** Where they come from: below and around, as if the drift had brought them. */
  #scatter() {
    for (const speck of this.#specks) {
      speck.x = speck.homeX + random(-0.4, 0.4) * this.#size
      speck.y = speck.homeY + random(0.05, 0.45) * this.#size
      speck.delay = (speck.homeX / this.#width) * 0.35 + random(0, 0.3)
    }
  }

  protected frame(delta: number) {
    const seconds = Math.min(delta, 50) / 1000
    this.#time += seconds
    const reach = REACH * this.#size
    const pointer = this.#pointer
    const drag = Math.exp(-DRAG * seconds)
    for (const speck of this.#specks) {
      if (this.#time < speck.delay) continue
      let pushX = (speck.homeX - speck.x) * PULL
      let pushY = (speck.homeY - speck.y) * PULL
      if (pointer) {
        const dx = speck.x - pointer.x
        const dy = speck.y - pointer.y
        const distance = Math.hypot(dx, dy) || 1
        if (distance < reach) {
          const force = (reach - distance) * PUSH
          pushX += (dx / distance) * force
          pushY += (dy / distance) * force
        }
      }
      speck.speedX = (speck.speedX + pushX * seconds) * drag
      speck.speedY = (speck.speedY + pushY * seconds) * drag
      speck.x += speck.speedX * seconds
      speck.y += speck.speedY * seconds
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
    const dark = document.documentElement.classList.contains('dark')
    const colours = ALPHAS.map(
      (alpha) => `rgba(${dark ? '225, 225, 230' : '70, 70, 78'}, ${alpha})`,
    )
    let shade = -1
    ctx.clearRect(0, 0, this.#width, this.#height)
    for (const speck of this.#specks) {
      let { x, y, radius } = speck
      if (!this.reducedMotion) {
        x += Math.sin(this.#time * 0.9 + speck.phase) * 0.7
        y += Math.cos(this.#time * 0.7 + speck.phase) * 0.7
        // They appear on the way, so none is seen cut off by the canvas edge.
        radius *= Math.min(1, Math.max(0, this.#time - speck.delay) * 2)
        const aloft = this.#time - FORMING
        if (speck.flight && aloft > 0) {
          // A third of each round at home, then up, shrinking away.
          const round = (aloft / speck.flight + speck.phase / 7) % 1
          const turn = Math.max(0, round * 1.5 - 0.5) * Math.min(1, aloft)
          x += Math.sin(turn * 5 + speck.phase) * turn * this.#size * 0.09
          y -= turn ** 1.4 * this.#size * 0.5
          radius *= 1 - turn
        }
      }
      if (radius < 0.1) continue
      if (speck.shade !== shade) ctx.fillStyle = colours[(shade = speck.shade)]
      // One circle at a time: a path of hundreds takes several times longer to fill.
      ctx.beginPath()
      ctx.arc(x, y, radius, 0, Math.PI * 2)
      ctx.fill()
    }
  }
}
