import { globSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import {
  defineConfig,
  presetAttributify,
  presetIcons,
  presetWind3,
  transformerDirectives,
} from 'unocss'
import { attributifyClassesInHtml } from './src/utils/rehype-attributify.ts'

export default defineConfig({
  content: {
    // Markdown is read by the content loader with `fs`, so Vite never hands it
    // to the extractor and utility classes written inside content would never
    // be generated. `.md` passes UnoCSS's default pipeline filter, so listing
    // the files here is enough.
    filesystem: ['src/content/**/*.md'],
    // Build-time modules that emit markup with utility classes. They are
    // server-only, and `.ts` is *not* in UnoCSS's default
    // `content.pipeline.include`, so `filesystem` would read them and then
    // discard them. `inline` bypasses that filter, which is what it is for;
    // the function form keeps the reads lazy and off the config's synchronous
    // path. Every Markdown component renderer is listed by the glob; any other
    // plugin that writes a `class` belongs in this list too.
    inline: [
      ...globSync('src/markdown/components/*.ts', {
        cwd: fileURLToPath(new URL('.', import.meta.url)),
      }).sort(),
      'src/utils/remark-ascii.ts',
      'src/utils/photo-markup.ts',
    ].map((id) => async () => ({
      id,
      code: await readFile(new URL(`./${id}`, import.meta.url), 'utf8'),
    })),
  },
  // Content uses attributify syntax in raw HTML
  // (`<p flex="~ gap-4 wrap">`, `<span op75 i-simple-icons-x />`). The markdown
  // pipeline turns those into plain classes (src/utils/rehype-attributify.ts);
  // this extractor derives the same classes from the same rule, so the
  // utilities exist as `.class` selectors and not only as `[attr]` ones.
  extractors: [
    {
      name: 'content-attributify',
      extract({ code, id }) {
        if (!id?.endsWith('.md')) return undefined
        return attributifyClassesInHtml(code)
      },
    },
  ],
  // Cascade layers (src/styles/layers.css): the preflights (and the web-fonts
  // preset's, empty with `provider: 'none'`) join the reset; icons, shortcuts
  // and utilities, in UnoCSS's own order, are `utilities`. `imports` stays
  // unlayered: `@import` cannot sit in a layer block.
  outputToCssLayers: {
    cssLayerName: (layer) =>
      layer === 'imports'
        ? null
        : layer === 'preflights' || layer === 'fonts'
          ? 'reset'
          : 'utilities',
  },
  shortcuts: [
    {
      'bg-base': 'bg-[var(--c-bg)]',
      'color-base': 'text-black dark:text-white',
      'border-base': 'border-[#8884]',
      'quote-wisper': 'font-wisper font-bold op80 text-1.75rem leading-2rem',
      'img-wide':
        'block w-full rounded-[var(--radius-block)] shadow !my-[1.75em] lg:!w-[120%] lg:!-mx-[10%] lg:!max-w-none',
    },
  ],
  rules: [
    [
      /^slide-enter-(\d+)$/,
      ([, n]) => ({
        '--enter-stage': n,
      }),
    ],
  ],
  presets: [
    presetIcons({
      extraProperties: {
        display: 'inline-block',
        height: '1.2em',
        width: '1.2em',
        'vertical-align': 'text-bottom',
      },
    }),
    presetAttributify(),
    presetWind3(),
  ],
  // The `font-*` utilities. The faces are self-hosted from /fonts and declared
  // in the committed src/styles/fonts.css (`pnpm fonts:css`). Each value is the
  // family name, unquoted, prepended to presetWind3's default stack.
  theme: {
    fontFamily: {
      sans: 'Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,"Noto Sans",sans-serif,"Apple Color Emoji","Segoe UI Emoji","Segoe UI Symbol","Noto Color Emoji"',
      mono: 'IBM Plex Mono,ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,"Liberation Mono","Courier New",monospace',
      condensed: 'Roboto Condensed',
      wisper: 'Caveat',
    },
  },
  transformers: [transformerDirectives()],
  safelist: [
    'img-wide',
    'i-solar:pin-bold',
    'i-ri-question-line',
    'i-ri-arrow-right-s-line',
    'i-carbon-translate',
    'i-ri-menu-2-fill',
    'i-ri-sun-fill',
    'i-ri-moon-fill',
    'i-ri-close-line',
    'i-ri-search-line',
    'i-ri-arrow-up-line',
    'i-ri-rss-fill',
    'i-mingcute-telegram-fill',
    'i-ri-links-line',
    'i-ri-check-line',
    'i-ri-play-fill',
    'i-ri-pause-fill',
    'i-ri-download-line',
    'i-ri-alert-line',
    'i-ri-corner-left-up-line',
    'i-carbon-language',
    'i-carbon-checkmark',
    'i-carbon-arrow-up-right',
    'i-carbon-at',
    'i-fluent-skip-back-15-20-regular',
    'i-fluent-skip-forward-15-20-regular',
    // Heading-copy toast states (HeadingCopyToast.astro, heading-copy.ts).
    'i-ri-error-warning-line',
    'text-amber-500',
    'text-emerald-400',
    // Gallery view toggle: set by PhotoGallery.astro's <script>, which the
    // extractor does not see.
    'i-ri-grid-line',
    'rotate-180',
    // Photo viewer buttons: PhotoSwipe's icon options in photo-viewer.ts.
    'i-lucide-x',
    'i-lucide-chevron-left',
    'i-lucide-chevron-right',
    'i-lucide-zoom-in',
    'i-lucide-zoom-out',
  ],
})
