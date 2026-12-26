/**
 * Writes `dist/llms.txt` (https://llmstxt.org): a short Markdown map of the
 * site. Keep the introduction and navigation here. Publications come from
 * the same content model as the feeds, and languages from the locale config.
 */
import type { ContentRecord } from '../src/content-model/record.ts'
import type { SupportedLocale } from '../src/locales/config.ts'
import { writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import process from 'node:process'
import { pathToFileURL } from 'node:url'
import { loadSite } from '../src/content-model/from-fs.ts'
import { getFeedName, localeConfig, supportedLocales } from '../src/locales/config.ts'
import { telegramChannel } from '../src/utils/contacts.ts'
import { siteOrigin } from '../src/utils/site.ts'

// List each publication once, using the English site as the entry point.
const LOCALE: SupportedLocale = 'en'

const url = (path: string) => new URL(path, siteOrigin).toString()

/** Keeps a summary on one list line: the format puts notes after `: `. */
const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim()

function entry(record: ContentRecord) {
  const note = oneLine(record.data.description || record.excerpt || '')
  return `- [${record.title}](${url(record.path)})${note ? `: ${note}` : ''}`
}

export function buildLlmsTxt(
  articles: readonly ContentRecord[],
  finds: readonly ContentRecord[],
): string {
  const bio = articles.find((record) => record.slug === 'who-is-teslak')
  const writing = articles.filter((record) => record !== bio)
  const languages = supportedLocales.map((locale) => {
    const name = localeConfig[locale].nativeName.toLowerCase()
    const feed = getFeedName(locale)
    return `- [${name}](${url(`/${locale}`)}) · [rss](${url(`/${feed}.xml`)}) · [json](${url(`/${feed}.json`)})`
  })

  return [
    `# ${localeConfig[LOCALE].siteName.toLowerCase()}`,
    '',
    "> hi, i'm teslak. building cross-disciplinary depth, learning something new every day. following an academic approach and a scientific worldview.",
    '',
    "most of my career has been in ux design and product development. worked on a fintech crm, at a product design studio, and at ai startups. shipped projects for major corporations and agencies. over the years, i've built hundreds of digital products.",
    '',
    `my first real dive into neural networks began with an article about artbreeder. i was already using gpt when openai announced chatgpt on november 30, 2022. [shared the news](${telegramChannel.url}/2929) on my telegram channel [${telegramChannel.name}](${telegramChannel.url}) that same day. i regularly share news and my thoughts there, often as stories unfold.`,
    '',
    "in early 2024, i joined an rpa startup building a semi-local assistant that controls a computer. since 2025, i've been building ai agents for various companies, from individual assistants to coordinated swarms. in 2026, i started building startups as a solo founder.",
    '',
    "i'm into research, working with data, and learning across disciplines. i have a soft spot for bioinformatics. i write my own texts.",
    '',
    '## start here',
    '',
    ...(bio ? [`- [who is teslak](${url(bio.path)}): my background and how i got the name`] : []),
    `- [notes](${url('/en/notes')}): things i've written`,
    `- [articles](${url('/en/articles')}): longer writing`,
    `- [finds](${url('/en/finds')}): things i've come across`,
    `- [projects](${url('/en/projects')}): things i've worked on`,
    `- [photos](${url('/en/photos')}): things i've photographed`,
    `- [now](${url('/en/now')}): what i'm up to`,
    '',
    ...(writing.length ? ['## articles and notes', '', ...writing.map(entry), ''] : []),
    ...(finds.length ? ['## finds', '', ...finds.map(entry), ''] : []),
    '## languages and feeds',
    '',
    ...languages,
    '',
  ].join('\n')
}

async function main() {
  const site = await loadSite()
  // Indexable only: the file advertises what the sitemap does, never a draft
  // or a page kept out of search.
  const published = (kind: 'blog' | 'note' | 'find') =>
    site
      .listFor(LOCALE, kind)
      .flatMap((record) => [record, ...(record.parts ?? [])])
      .filter((record) => record.indexable)
  const seen = new Set<string>()
  const articles = [...published('blog'), ...published('note')].filter(
    (record) => !seen.has(record.slug) && seen.add(record.slug),
  )
  const out = resolve('dist/llms.txt')
  await writeFile(out, buildLlmsTxt(articles, published('find')), 'utf-8')
  console.log(`[llms] ${articles.length} articles → ${out}`)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main()
