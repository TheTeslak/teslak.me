/**
 * The site-wide stylesheet entry and the one place `virtual:uno.css` is
 * imported. The UnoCSS integration injects this module into every page
 * (`injectEntry` in astro.config.ts), which makes it the first stylesheet on
 * every page — required, because layers.css declares the cascade order and the
 * first mention of a layer fixes its position. astro.config.ts also names its
 * chunk `global`.
 *
 * Everything else is imported where it is used: main.css, fonts.css and the
 * `.prose` sheets by Default.astro, Markdown styles by the pages that render
 * Markdown (content.ts), feature sheets by their feature.
 */
import './layers.css'
import 'virtual:uno.css'
