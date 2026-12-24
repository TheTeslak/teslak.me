/**
 * Reloads the page in `astro dev` when a `src/locales/*.ftl` file changes.
 * The files are read with `node:fs` (src/locales/messages.ts), so Vite does
 * not see them as modules and would otherwise keep showing the old strings;
 * `messages.ts` re-reads a file whose mtime changed. Production is untouched.
 */
import type { AstroIntegration } from 'astro'

export default function fluentDev(): AstroIntegration {
  return {
    name: 'fluent-dev',
    hooks: {
      'astro:server:setup': ({ server }) => {
        server.watcher.add('src/locales/*.ftl')
        server.watcher.on('change', (file) => {
          if (file.endsWith('.ftl')) server.ws.send({ type: 'full-reload' })
        })
      },
    },
  }
}
