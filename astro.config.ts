import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import process from 'node:process'
import { unified } from '@astrojs/markdown-remark'
import {
  transformerNotationDiff,
  transformerNotationHighlight,
  transformerNotationWordHighlight,
} from '@shikijs/transformers'
import UnoCSS from '@unocss/astro'
import { defineConfig } from 'astro/config'
import fluentDev from './src/integrations/fluent-dev.ts'
import pagefindDev from './src/integrations/pagefind-dev.ts'
import testFixtures, { TEST_FIXTURES_OUT_DIR } from './src/integrations/test-fixtures.ts'
import { defaultLocale, LOCALE_COOKIE_NAME, supportedLocales } from './src/locales/config.ts'
import {
  DISABLE_TRANSITIONS_CSS,
  localeRedirectScript,
  photoswipeStyleText,
  THEME_BOOTSTRAP,
} from './src/utils/inline-sources.ts'
import {
  markdownProcessorOptions,
  remarkPlugins,
  siteRehypePlugins,
} from './src/utils/markdown-pipeline.ts'
import { siteOrigin } from './src/utils/site.ts'

/** A CSP source hash of an exact inline text (`script-src` / `style-src`). */
function cspHash(text: string) {
  return `sha256-${createHash('sha256').update(text).digest('base64')}` as const
}

// What `src/pages/index.astro` and `photo-viewer-engine.ts` (`?raw`) emit.
const localeRedirect = localeRedirectScript(supportedLocales, defaultLocale, LOCALE_COOKIE_NAME)
const viewerCss = readFileSync(new URL('./src/styles/photo-viewer.css', import.meta.url), 'utf8')
const photoswipeCss = readFileSync(
  createRequire(import.meta.url).resolve('photoswipe/style.css'),
  'utf8',
)

// Set only by playwright.config.ts for its fixtures server: adds the test
// pages and builds into a tree of their own, never into dist/.
const withTestFixtures = process.env.TEST_FIXTURES === '1'

// https://astro.build/config
export default defineConfig({
  site: siteOrigin,
  output: 'static',
  ...(withTestFixtures && {
    outDir: TEST_FIXTURES_OUT_DIR,
    cacheDir: './.work/astro-cache-fixtures',
  }),
  trailingSlash: 'never',
  build: {
    // `file` matches `trailingSlash: 'never'` — canonical URLs and emitted
    // files agree (`/en/notes` → `en/notes.html`).
    format: 'file',
  },
  // Navigation is native (no client router); prefetching internal links on
  // hover/focus keeps it instant. No link carries `data-astro-prefetch`, so
  // every same-origin link opts in.
  prefetch: {
    prefetchAll: true,
    defaultStrategy: 'hover',
  },
  // A `<meta http-equiv="content-security-policy">` on every page. Astro adds
  // the hashes of every script and stylesheet it bundles or inlines; the
  // inline texts it does not see are hashed below. Not active in `astro dev`.
  // `frame-ancestors` cannot be set from a `<meta>`; it is in public/_headers.
  security: {
    csp: {
      directives: [
        "default-src 'self'",
        // `data:`: blurhash placeholders and UnoCSS icon masks. The two hosts
        // are the YouTube embed's default poster and the template page's
        // MediaCard covers.
        "img-src 'self' data: https://i.ytimg.com https://covers.openlibrary.org",
        "font-src 'self'",
        // The search index (Pagefind).
        "connect-src 'self'",
        // Exactly the origin src/markdown/components/youtube-embed.ts emits.
        'frame-src https://www.youtube-nocookie.com',
        "object-src 'none'",
        "base-uri 'self'",
      ],
      scriptDirective: {
        // Pagefind is WebAssembly. Its worker has a policy of its own, but where
        // the worker cannot start it runs in the page.
        resources: ["'self'", "'wasm-unsafe-eval'"],
        hashes: [cspHash(THEME_BOOTSTRAP), cspHash(localeRedirect)],
      },
      styleDirective: {
        // Shiki writes `style="--shiki-light:…"` per token and the markup has
        // `style="--photo-ratio:…"`, so style attributes are allowed, while
        // `<style>` elements still need a hash (the hashes follow `element`
        // into `style-src-elem`). Both entries are scoped, so Astro does not
        // warn about mixing them with a plain `style-src` source.
        resources: [
          { resource: "'self'", kind: 'element' },
          { resource: "'unsafe-inline'", kind: 'attribute' },
        ],
        // `<style>` elements scripts create at runtime: the theme switch's
        // transition blocker, PhotoSwipe's stylesheet and the viewer's own.
        hashes: [
          cspHash(DISABLE_TRANSITIONS_CSS),
          cspHash(photoswipeStyleText(photoswipeCss)),
          cspHash(viewerCss),
        ],
      },
    },
  },
  i18n: {
    defaultLocale,
    locales: supportedLocales,
    routing: {
      prefixDefaultLocale: true,
      redirectToDefaultLocale: false,
    },
  },
  integrations: [
    // Every page imports src/styles/global.ts first: the cascade layer order,
    // the reset and the UnoCSS output (the one `virtual:uno.css` import).
    UnoCSS({ injectReset: false, injectEntry: "import '~/styles/global.ts'" }),
    fluentDev(),
    ...(withTestFixtures ? [testFixtures()] : []),
    // The sitemap is generated by scripts/generate-seo.ts (hreflang groups,
    // draft/alias filtering, lastmod) — the generic integration cannot model
    // the fallback-alias rules, so it is intentionally not used.
  ],
  vite: {
    plugins: [pagefindDev()],
    server: {
      // The platform's dev preview is served under its own host name.
      allowedHosts: process.env.VITE_ALLOWED_HOST ? [process.env.VITE_ALLOWED_HOST] : [],
    },
    resolve: {
      alias: {
        '~': new URL('./src', import.meta.url).pathname,
      },
    },
    environments: {
      // Static pages are rendered by the prerender build, whose chunk names
      // become the stylesheet names. Left alone, the site-wide CSS joins the
      // shared chunk of whatever every page also imports (it would ship as
      // `i18n.*.css`); this names it `global.*.css` after its entry.
      prerender: {
        build: {
          rolldownOptions: {
            output: {
              codeSplitting: {
                groups: [
                  {
                    name: 'global',
                    // The entry, its stylesheet and UnoCSS's virtual module.
                    test: /[\\/]src[\\/]styles[\\/](?:global\.ts|layers\.css)$|__uno\.css$/,
                  },
                ],
              },
            },
          },
        },
      },
    },
  },
  markdown: {
    processor: unified({
      ...markdownProcessorOptions,
      remarkPlugins: [...remarkPlugins],
      rehypePlugins: [...siteRehypePlugins],
    }),
    shikiConfig: {
      themes: {
        dark: 'vitesse-dark',
        light: 'vitesse-light',
      },
      // With `defaultColor: false` Shiki emits `--shiki-light` / `--shiki-dark`
      // per token; `src/styles/markdown.css` reads exactly those names.
      defaultColor: false,
      transformers: [
        transformerNotationDiff(),
        transformerNotationHighlight(),
        transformerNotationWordHighlight(),
      ],
    },
  },
})
