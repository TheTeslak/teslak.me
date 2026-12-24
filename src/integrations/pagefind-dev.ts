/**
 * Serves the last build's `dist/pagefind/` in `astro dev`: the index is made
 * from built pages, so dev has none of its own. An edit becomes searchable
 * after the next `pnpm build`.
 *
 * A Vite plugin, because Astro skips its own dev hooks when `NODE_ENV` is
 * `production`, as it is in some preview containers.
 */
import type { ViteUserConfig } from 'astro'
import { readFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'

type VitePlugin = Extract<NonNullable<ViteUserConfig['plugins']>[number], { name: string }>

const ROOT = resolve('dist/pagefind')
const TYPES: Record<string, string> = {
  '.js': 'text/javascript',
  '.json': 'application/json',
}

export default function pagefindDev(): VitePlugin {
  return {
    name: 'pagefind-dev',
    configureServer(server) {
      server.middlewares.use('/pagefind', async (request, response, next) => {
        const { pathname } = new URL(request.url ?? '/', 'http://localhost')
        const file = resolve(ROOT, `.${pathname}`)
        if (!file.startsWith(ROOT + sep)) return next()
        try {
          const body = await readFile(file)
          response.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream')
          response.end(body)
        } catch {
          next()
        }
      })
    },
  }
}
