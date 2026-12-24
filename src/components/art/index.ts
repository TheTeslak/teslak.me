/**
 * Background art: registers one custom element per style. Loaded by
 * src/scripts/art-router.ts through a dynamic `import()` only once a style is
 * shown; layout (position, mask, dark inversion) lives in `Default.astro`'s CSS.
 */
import { ArtCellular } from './cellular.ts'
import { ArtPlum } from './plum.ts'
import { ArtTopography } from './topography.ts'

const registry: [string, CustomElementConstructor][] = [
  ['art-plum', ArtPlum],
  ['art-cellular', ArtCellular],
  ['art-topography', ArtTopography],
]
for (const [name, ctor] of registry) {
  if (!customElements.get(name)) customElements.define(name, ctor)
}
