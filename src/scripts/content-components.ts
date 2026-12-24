// ---- content components, loaded only where their markup is ----
// Each module initialises itself on import, so importing it when its markup
// is on the page is enough, and articles without these components do not
// pay for their JavaScript.

import { onMarkup } from './markup.ts'

const modules: [selector: string, load: () => Promise<unknown>][] = [
  ['ascii-art', () => import('./ascii-art.ts')],
  ['[data-glossary-term]', () => import('./glossary.ts')],
  ['[data-copy]', () => import('./copy-actions.ts')],
  ['info-popover', () => import('./popover.ts')],
  // The wrapper only; it imports the Three.js engine itself on first visibility.
  ['lightning-glow', () => import('./lightning-glow.ts')],
  ['[data-translation-stats]', () => import('./translation-stats.ts')],
]
onMarkup((root) => {
  for (const [selector, load] of modules) {
    if (root.querySelector(selector)) load().catch(() => {})
  }
})
