/** `plum`: branches grow from the viewport edges until the tree is complete, then the loop stops. */
import { appendCanvas, ArtElement, initCanvas } from './base.ts'

const r180 = Math.PI
const r90 = Math.PI / 2
const r15 = Math.PI / 12
const PLUM_COLOR = '#88888825'
const MIN_BRANCH = 30
const PLUM_LENGTH = 6
const MAX_SEGMENTS = 20000
const STATIC_DRAW_LIMIT = 4000
const PLUM_INTERVAL = 1000 / 40

interface Branch {
  dx: number
  dy: number
  right: boolean
  bottom: boolean
  segments: [number, number, number, number][]
}
type Step = () => void

function polar2cart(x = 0, y = 0, r = 0, theta = 0) {
  return [x + r * Math.cos(theta), y + r * Math.sin(theta)]
}

export class ArtPlum extends ArtElement {
  #canvas: HTMLCanvasElement | null = null
  #ctx: CanvasRenderingContext2D | null = null
  #width = 0
  #height = 0
  #branches: Branch[] = []
  #segmentCount = 0
  #steps: Step[] = []
  #lastTime = 0
  #snapshot: HTMLCanvasElement | undefined

  protected mount() {
    const canvas = appendCanvas(this)
    this.#canvas = canvas
    this.#width = window.innerWidth
    this.#height = window.innerHeight
    this.#ctx = initCanvas(canvas, this.#width, this.#height)
    this.#lastTime = performance.now()
    this.#start()
  }

  #step(branch: Branch, x: number, y: number, rad: number, counter = { value: 0 }) {
    const ctx = this.#ctx!
    const length = Math.random() * PLUM_LENGTH
    counter.value += 1

    const [nx, ny] = polar2cart(x, y, length, rad)

    ctx.beginPath()
    ctx.moveTo(x + branch.dx, y + branch.dy)
    ctx.lineTo(nx + branch.dx, ny + branch.dy)
    ctx.stroke()
    branch.segments.push([x, y, nx, ny])
    this.#segmentCount++

    const rad1 = rad + Math.random() * r15
    const rad2 = rad - Math.random() * r15

    if (
      this.#segmentCount >= MAX_SEGMENTS ||
      nx + branch.dx < -100 ||
      nx + branch.dx > this.#width + 100 ||
      ny + branch.dy < -100 ||
      ny + branch.dy > this.#height + 100
    )
      return

    const rate = counter.value <= MIN_BRANCH ? 0.8 : 0.5
    if (Math.random() < rate) this.#steps.push(() => this.#step(branch, nx, ny, rad1, counter))
    if (Math.random() < rate) this.#steps.push(() => this.#step(branch, nx, ny, rad2, counter))
  }

  protected frame() {
    if (performance.now() - this.#lastTime < PLUM_INTERVAL) return
    const prevSteps = this.#steps
    this.#steps = []
    this.#lastTime = performance.now()
    if (!prevSteps.length) this.finish()
    // Half of the steps wait a frame, for a more organic growth.
    prevSteps.forEach((step) => {
      if (Math.random() < 0.5) this.#steps.push(step)
      else step()
    })
  }

  /** Bound actual draw calls, not generations of a branching work queue. */
  protected renderStatic() {
    let remaining = STATIC_DRAW_LIMIT
    while (this.#steps.length && remaining > 0) {
      const nextSteps = this.#steps
      this.#steps = []
      for (const step of nextSteps) {
        if (remaining-- <= 0) break
        step()
      }
    }
    this.#steps = []
    this.finished = true
  }

  #start() {
    const ctx = this.#ctx!
    const width = this.#width
    const height = this.#height
    ctx.clearRect(0, 0, width, height)
    ctx.lineWidth = 1
    ctx.strokeStyle = PLUM_COLOR
    this.#branches.length = 0
    this.#segmentCount = 0
    const randomMiddle = () => Math.random() * 0.6 + 0.2
    const roots = [
      { x: randomMiddle() * width, y: -5, rad: r90, edge: 'top' },
      { x: randomMiddle() * width, y: height + 5, rad: -r90, edge: 'bottom' },
      { x: -5, y: randomMiddle() * height, rad: 0, edge: 'left' },
      { x: width + 5, y: randomMiddle() * height, rad: r180, edge: 'right' },
    ]
    if (width < 500) roots.length = 2
    this.#steps = roots.map(({ x, y, rad, edge }) => {
      const branch: Branch = {
        dx: 0,
        dy: 0,
        right: edge === 'right' || (edge !== 'left' && x >= width / 2),
        bottom: edge === 'bottom' || (edge !== 'top' && y >= height / 2),
        segments: [],
      }
      this.#branches.push(branch)
      return () => this.#step(branch, x, y, rad)
    })
    if (this.reducedMotion) this.renderStatic()
    else this.finished = false
  }

  /** Keep the drawing: shift edge-anchored branches, redraw, cross-fade the old frame. */
  protected resize() {
    const canvas = this.#canvas!
    this.#snapshot?.remove()
    this.#snapshot = undefined
    if (!this.reducedMotion && canvas.parentElement) {
      const previous = document.createElement('canvas')
      previous.width = canvas.width
      previous.height = canvas.height
      previous.style.cssText = `position:absolute;left:0;top:0;width:${this.#width}px;height:${this.#height}px;pointer-events:none`
      previous.getContext('2d')?.drawImage(canvas, 0, 0)
      canvas.parentElement.appendChild(previous)
      this.#snapshot = previous
      const fade = previous.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 180,
        easing: 'ease-out',
      })
      fade.onfinish = () => previous.remove()
    }
    const width = window.innerWidth
    const height = window.innerHeight
    const dw = width - this.#width
    const dh = height - this.#height
    this.#width = width
    this.#height = height
    for (const branch of this.#branches) {
      if (branch.right) branch.dx += dw
      if (branch.bottom) branch.dy += dh
    }
    const ctx = initCanvas(canvas, width, height)
    this.#ctx = ctx
    ctx.lineWidth = 1
    ctx.strokeStyle = PLUM_COLOR
    for (const branch of this.#branches) {
      for (const [x, y, nx, ny] of branch.segments) {
        ctx.beginPath()
        ctx.moveTo(x + branch.dx, y + branch.dy)
        ctx.lineTo(nx + branch.dx, ny + branch.dy)
        ctx.stroke()
      }
    }
  }

  protected dispose() {
    this.#snapshot?.remove()
    this.#snapshot = undefined
    this.#canvas = null
    this.#ctx = null
    this.#branches = []
    this.#steps = []
  }
}
