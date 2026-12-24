/**
 * `dist/_redirects`: short URLs for all six locale feeds and the external
 * profiles. Pages have no rules here: an address without a locale goes to the
 * visitor's locale through the worker (src/locales/redirects.ts).
 *
 * Cloudflare Workers static assets read this file. It cannot match on host:
 * `www` → apex and http → https are zone settings (README.md, "Deploy").
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import process from 'node:process'

const REDIRECTS = `/rss /feed.xml 301
/rss.xml /feed.xml 301
/feed /feed.xml 301
/atom /feed.atom 301
/atom.xml /feed.atom 301
/jsonfeed /feed.json 301
/json-feed /feed.json 301

/en/rss /feed.xml 301
/en/feed /feed.xml 301
/ru/rss /feed-ru.xml 301
/ru/feed /feed-ru.xml 301
/es/rss /feed-es.xml 301
/es/feed /feed-es.xml 301
/pt/rss /feed-pt.xml 301
/pt/feed /feed-pt.xml 301
/de/rss /feed-de.xml 301
/de/feed /feed-de.xml 301
/fr/rss /feed-fr.xml 301
/fr/feed /feed-fr.xml 301

/github https://github.com/theteslak 301
/gh https://github.com/theteslak 301
/x https://x.com/theteslak 301
/twitter https://x.com/theteslak 301
/instagram https://instagram.com/theteslak 301
/ig https://instagram.com/theteslak 301

/sitemap /sitemap.xml 301
/sitemap/ /sitemap.xml 301
`

async function run() {
  await mkdir(resolve('dist'), { recursive: true })
  await writeFile(resolve('dist/_redirects'), REDIRECTS, 'utf-8')
  console.log('[Redirects] Wrote dist/_redirects')
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})
