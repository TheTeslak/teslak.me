/** `cellular`: Conway's Life on a dot grid, with fades, reseeded with a methuselah every 60 generations. */
import { appendCanvas, ArtElement, frameFactor, initCanvas } from './base.ts'

const CELL_SIZE = 12
const TICK_INTERVAL = 1400
const INITIAL_DENSITY = 0.15
const FADE_SPEED = 0.007

const CELLULAR_PATTERNS = [
  // R-pentomino
  [
    [0, 1],
    [0, 2],
    [1, 0],
    [1, 1],
    [2, 1],
  ],
  // Acorn
  [
    [0, 1],
    [1, 3],
    [2, 0],
    [2, 1],
    [2, 4],
    [2, 5],
    [2, 6],
  ],
  // Diehard
  [
    [0, 6],
    [1, 0],
    [1, 1],
    [2, 1],
    [2, 5],
    [2, 6],
    [2, 7],
  ],
]

export class ArtCellular extends ArtElement {
  #canvas: HTMLCanvasElement | null = null
  #ctx: CanvasRenderingContext2D | null = null
  #width = 0
  #height = 0
  #cols = 0
  #rows = 0
  /** 0 = dead, 1 = alive. */
  #grid: number[][] = []
  /** Visual opacity, for the fade in and out. */
  #opacity: number[][] = []
  #lastTick = 0
  #generationCount = 0

  protected mount() {
    const canvas = appendCanvas(this)
    this.#canvas = canvas
    this.#width = window.innerWidth
    this.#height = window.innerHeight
    this.#ctx = initCanvas(canvas, this.#width, this.#height)
    this.#cols = Math.ceil(this.#width / CELL_SIZE) + 2
    this.#rows = Math.ceil(this.#height / CELL_SIZE) + 2
    const { g, o } = this.#createGrid()
    this.#grid = g
    this.#opacity = o
    this.#lastTick = performance.now()
    this.#generationCount = 0
    this.frame()
  }

  #createGrid() {
    const g: number[][] = []
    const o: number[][] = []
    for (let r = 0; r < this.#rows; r++) {
      g[r] = []
      o[r] = []
      for (let c = 0; c < this.#cols; c++) {
        g[r][c] = Math.random() < INITIAL_DENSITY ? 1 : 0
        o[r][c] = g[r][c] ? Math.random() * 0.5 : 0
      }
    }
    return { g, o }
  }

  #countNeighbors(r: number, c: number) {
    const rows = this.#rows
    const cols = this.#cols
    let count = 0
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue
        count += this.#grid[(r + dr + rows) % rows][(c + dc + cols) % cols]
      }
    }
    return count
  }

  #nextGeneration() {
    const next: number[][] = []
    for (let r = 0; r < this.#rows; r++) {
      next[r] = []
      for (let c = 0; c < this.#cols; c++) {
        const neighbors = this.#countNeighbors(r, c)
        // Survival on 2 or 3 neighbours, birth on exactly 3.
        if (this.#grid[r][c] === 1) next[r][c] = neighbors === 2 || neighbors === 3 ? 1 : 0
        else next[r][c] = neighbors === 3 ? 1 : 0
      }
    }
    this.#grid = next
  }

  /** Inject a methuselah to keep the field alive. */
  #injectPattern() {
    const cr = Math.floor(Math.random() * (this.#rows - 10)) + 5
    const cc = Math.floor(Math.random() * (this.#cols - 10)) + 5
    const pattern = CELLULAR_PATTERNS[Math.floor(Math.random() * CELLULAR_PATTERNS.length)]
    for (const [dr, dc] of pattern) this.#grid[(cr + dr) % this.#rows][(cc + dc) % this.#cols] = 1
  }

  protected frame(delta = 0) {
    const ctx = this.#ctx!
    const factor = frameFactor(delta)
    const now = performance.now()

    if (now - this.#lastTick > TICK_INTERVAL) {
      this.#nextGeneration()
      this.#lastTick = now
      this.#generationCount++
      if (this.#generationCount % 60 === 0) this.#injectPattern()
    }

    for (let r = 0; r < this.#rows; r++) {
      for (let c = 0; c < this.#cols; c++) {
        const target = this.#grid[r][c] === 1 ? 0.15 : 0
        const current = this.#opacity[r][c]
        if (current < target) this.#opacity[r][c] = Math.min(current + FADE_SPEED * factor, target)
        else if (current > target)
          this.#opacity[r][c] = Math.max(current - FADE_SPEED * 0.5 * factor, target)
      }
    }

    ctx.clearRect(0, 0, this.#width, this.#height)
    for (let r = 0; r < this.#rows; r++) {
      for (let c = 0; c < this.#cols; c++) {
        const opacity = this.#opacity[r][c]
        if (opacity > 0.01) {
          const x = c * CELL_SIZE
          const y = r * CELL_SIZE
          const radius = (CELL_SIZE / 2 - 1) * Math.min(opacity / 0.15, 1)
          ctx.beginPath()
          ctx.arc(x + CELL_SIZE / 2, y + CELL_SIZE / 2, Math.max(radius, 0.5), 0, Math.PI * 2)
          ctx.fillStyle = `rgba(136, 136, 136, ${opacity})`
          ctx.fill()
        }
      }
    }
  }

  protected renderStatic() {
    this.frame()
  }

  /** Copy the overlapping grid and opacities into the resized grid. */
  protected resize() {
    this.#width = window.innerWidth
    this.#height = window.innerHeight
    this.#ctx = initCanvas(this.#canvas!, this.#width, this.#height)
    const oldGrid = this.#grid
    const oldOpacity = this.#opacity
    this.#cols = Math.ceil(this.#width / CELL_SIZE) + 2
    this.#rows = Math.ceil(this.#height / CELL_SIZE) + 2
    const next = this.#createGrid()
    for (let r = 0; r < Math.min(this.#rows, oldGrid.length); r++) {
      for (let c = 0; c < Math.min(this.#cols, oldGrid[r].length); c++) {
        next.g[r][c] = oldGrid[r][c]
        next.o[r][c] = oldOpacity[r][c]
      }
    }
    this.#grid = next.g
    this.#opacity = next.o
    this.frame()
  }

  protected dispose() {
    this.#canvas = null
    this.#ctx = null
    this.#grid = []
    this.#opacity = []
  }
}
