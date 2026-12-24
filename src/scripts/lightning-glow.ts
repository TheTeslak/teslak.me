/**
 * `<lightning-glow>` — the wrapper around the WebGL particle bolt. The engine
 * itself, `src/components/lightning/engine.ts`, is the only module that
 * imports Three.js; it is fetched through the dynamic `import()` below the
 * first time the element scrolls into view, so `three` never loads on a page
 * without the bolt, nor on this one before it is seen.
 *
 * Behaviour:
 * - the engine starts while the element is visible and pauses when it is not;
 * - under `prefers-reduced-motion: reduce` the static SVG bolt is shown and
 *   any running engine is destroyed; turning the preference off again
 *   re-creates it if the element is in view;
 * - a WebGL failure (creation throws, context lost, a frame throws) shows the
 *   SVG for good;
 * - like the art engines' motion policy (`art/index.ts`), the engine also
 *   pauses while the tab is hidden or a modal is open.
 *
 * Both states are server-rendered by `rehype-components.ts` and toggled with
 * `hidden`. Each engine gets a fresh canvas and the old one's context is released, so reduced-motion flips do not accumulate live WebGL contexts.
 */
import type { LightningEngine } from '../components/lightning/engine.ts'

type Status = 'idle' | 'loading' | 'ready' | 'failed'

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)')

class LightningGlow extends HTMLElement {
  #abort: AbortController | null = null
  #status: Status = 'idle'
  #engine: LightningEngine | null = null
  /** Bumped to invalidate an engine import that is still in flight. */
  #token = 0
  #visible = false
  #reduced = false
  #modalOpen = false

  get #canvas() {
    return this.querySelector<HTMLCanvasElement>('[data-lightning-canvas]')
  }

  get #fallback() {
    return this.querySelector<HTMLElement>('[data-lightning-fallback]')
  }

  connectedCallback() {
    if (this.#abort) return
    const abort = new AbortController()
    this.#abort = abort
    const { signal } = abort
    const root = document.documentElement

    const motion = reducedMotion()
    this.#reduced = motion.matches
    this.#modalOpen = root.hasAttribute('data-modal-open')
    this.#render()

    motion.addEventListener('change', () => this.#onMotionChange(motion.matches), { signal })
    document.addEventListener('visibilitychange', () => this.#sync(), { signal })
    document.addEventListener(
      'modal:change',
      (event) => {
        const open = (event as CustomEvent<{ open?: boolean }>).detail?.open
        this.#modalOpen = typeof open === 'boolean' ? open : root.hasAttribute('data-modal-open')
        this.#sync()
      },
      { signal },
    )

    const observer = new IntersectionObserver((entries) => {
      const entry = entries[entries.length - 1]
      if (!entry) return
      this.#visible = entry.isIntersecting
      this.#sync()
    })
    observer.observe(this)
    signal.addEventListener('abort', () => observer.disconnect())
  }

  disconnectedCallback() {
    this.#abort?.abort()
    this.#abort = null
    this.#token++
    this.#destroyEngine()
    this.#status = 'idle'
    this.#visible = false
  }

  get #showFallback() {
    return this.#reduced || this.#status === 'failed'
  }

  /** Whether a ready engine should be animating right now. */
  get #shouldRun() {
    return this.#visible && document.visibilityState === 'visible' && !this.#modalOpen
  }

  #render() {
    const fallback = this.#showFallback
    const canvas = this.#canvas
    if (this.#fallback) this.#fallback.hidden = !fallback
    if (canvas) canvas.hidden = fallback
  }

  #sync() {
    if (this.#showFallback) return
    if (this.#visible && this.#status === 'idle') {
      void this.#initEngine()
      return
    }
    if (this.#status !== 'ready') return
    if (this.#shouldRun) this.#engine?.start()
    else this.#engine?.pause()
  }

  #onMotionChange(reduce: boolean) {
    this.#reduced = reduce
    if (reduce) {
      this.#token++
      this.#destroyEngine()
      if (this.#status !== 'failed') this.#status = 'idle'
    }
    this.#render()
    this.#sync()
  }

  async #initEngine() {
    if (this.#status === 'loading' || this.#status === 'ready' || this.#showFallback) return
    if (!this.#canvas) return

    const token = ++this.#token
    this.#status = 'loading'
    try {
      const { createLightningEngine } = await import('../components/lightning/engine.ts')
      const canvas = this.#canvas
      if (token !== this.#token || this.#showFallback || !canvas || !this.isConnected) {
        if (this.#status === 'loading') this.#status = 'idle'
        return
      }
      this.#engine = createLightningEngine(canvas, this, () => this.#fail())
      this.#status = 'ready'
      this.#sync()
    } catch (error) {
      console.error('Failed to initialize LightningGlow simulation:', error)
      this.#fail()
    }
  }

  #fail() {
    // The engine has already disposed of itself; only the canvas is left.
    this.#engine = null
    this.#replaceCanvas()
    this.#status = 'failed'
    this.#render()
  }

  #destroyEngine() {
    if (!this.#engine) return
    this.#engine.destroy()
    this.#engine = null
    this.#replaceCanvas()
  }

  /**
   * `renderer.dispose()` frees Three's resources but not the context itself,
   * which lives as long as its canvas. Lose it explicitly and swap in a fresh
   * canvas for the next engine.
   */
  #replaceCanvas() {
    const canvas = this.#canvas
    if (!canvas) return
    const gl = canvas.getContext('webgl2')
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    const fresh = canvas.cloneNode(false) as HTMLCanvasElement
    // Three's `setSize()` wrote a pixel size; the server markup had none.
    for (const name of ['style', 'width', 'height']) fresh.removeAttribute(name)
    canvas.replaceWith(fresh)
  }
}

if (!customElements.get('lightning-glow')) customElements.define('lightning-glow', LightningGlow)
