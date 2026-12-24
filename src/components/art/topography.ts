/** `topography`: contour lines displaced by 3D simplex noise drifting through time. */
import { createNoise3D } from 'simplex-noise'
import { appendCanvas, ArtElement, frameFactor, initCanvas } from './base.ts'

const TOPO_SPACING = 25
const TOPO_NOISE_SCALE = 0.003
const TOPO_AMPLITUDE = 120

export class ArtTopography extends ArtElement {
  #canvas: HTMLCanvasElement | null = null
  #ctx: CanvasRenderingContext2D | null = null
  #width = 0
  #height = 0
  #time = 0
  #noise3d = createNoise3D()

  protected mount() {
    const canvas = appendCanvas(this)
    this.#canvas = canvas
    this.#width = window.innerWidth
    this.#height = window.innerHeight
    this.#ctx = initCanvas(canvas, this.#width, this.#height)
    this.#time = 0
    this.#draw()
  }

  #draw() {
    const ctx = this.#ctx!
    const width = this.#width
    const height = this.#height
    ctx.clearRect(0, 0, width, height)
    ctx.lineWidth = 1
    ctx.strokeStyle = 'rgba(136, 136, 136, 0.2)'
    for (let y = 0; y <= height + TOPO_AMPLITUDE; y += TOPO_SPACING) {
      ctx.beginPath()
      for (let x = 0; x <= width + 10; x += 10) {
        const n = this.#noise3d(x * TOPO_NOISE_SCALE, y * TOPO_NOISE_SCALE, this.#time)
        const displacedY = y + n * TOPO_AMPLITUDE
        if (x === 0) ctx.moveTo(x, displacedY)
        else ctx.lineTo(x, displacedY)
      }
      ctx.stroke()
    }
  }

  protected frame(delta: number) {
    this.#time += 0.002 * frameFactor(delta)
    this.#draw()
  }

  protected renderStatic() {
    this.#draw()
  }

  protected resize() {
    this.#width = window.innerWidth
    this.#height = window.innerHeight
    this.#ctx = initCanvas(this.#canvas!, this.#width, this.#height)
    this.#draw()
  }

  protected dispose() {
    this.#canvas = null
    this.#ctx = null
  }
}
