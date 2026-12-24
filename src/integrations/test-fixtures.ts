/**
 * Test-only pages for the browser suite, built only with `TEST_FIXTURES=1`.
 *
 * `playwright.config.ts` starts a second server for them: an `astro build`
 * with the flag set, into `.work/dist-fixtures/` (see `astro.config.ts`), and
 * an `astro preview` of that tree. A normal `pnpm build` neither routes nor
 * emits them, so `dist/` and what is deployed never contain a fixture page.
 *
 * - `/en/fixture-article` — the file under `tests/e2e/content`, read into the
 *   content model next to `src/content` (`CONTENT_ROOTS`, set by
 *   `playwright.config.ts`) and routed like any article: the article chrome
 *   and every content component, whatever the real articles happen to contain.
 * - `/__fixtures__/list` — a Russian list with English entries, for the
 *   only-my-language filter (`tests/e2e/search.spec.ts`).
 * - `/ru/demo-iceland` — a compound article of four parts, and
 *   `/__fixtures__/compound`, a list with it.
 *   Its pictures are in `tests/e2e/public`, copied into the build.
 */
import type { AstroIntegration } from 'astro'
import { cp } from 'node:fs/promises'

export const TEST_FIXTURES_OUT_DIR = './.work/dist-fixtures'

export default function testFixtures(): AstroIntegration {
  return {
    name: 'test-fixtures',
    hooks: {
      'astro:config:setup': ({ injectRoute }) => {
        injectRoute({
          pattern: '/__fixtures__/list',
          entrypoint: new URL('../../tests/e2e/pages/list.astro', import.meta.url),
          prerender: true,
        })
        injectRoute({
          pattern: '/__fixtures__/compound',
          entrypoint: new URL('../../tests/e2e/pages/compound.astro', import.meta.url),
          prerender: true,
        })
      },
      'astro:build:done': async ({ dir }) => {
        await cp(new URL('../../tests/e2e/public/', import.meta.url), dir, { recursive: true })
      },
    },
  }
}
