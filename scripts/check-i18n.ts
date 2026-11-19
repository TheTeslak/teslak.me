import type { SupportedLocale } from '../src/locales/config'
import { basename, resolve } from 'node:path'
import process from 'node:process'
import fg from 'fast-glob'
import fs from 'fs-extra'
import matter from 'gray-matter'
import { unstable_readConfig } from 'wrangler'
import {
  getArticleFallbackSource,
  getArticleInfo,
  getArticleLocaleStates,
  getArticleServedLocales,
} from '../build/article'
import { contentSourceDirectory } from '../build/constants'
import { findSourceDirectory, getFindInfo } from '../build/find'
import localeRedirect, { config as localeRedirectConfig } from '../netlify/edge-functions/locale-redirect'
import {
  defaultLocale,
  isSupportedLocale,
  localeConfig,
  supportedLocales,
} from '../src/locales/config'
import { getPreferredLocale, negotiateLocale } from '../src/locales/negotiation'
import { localeRedirects } from '../src/locales/redirects'
import { getArticlePath, getArticleSearchPath } from '../src/logics/article-path'
import { getFindPath } from '../src/logics/find-path'
import { isPostIndexable, isPostRoutable } from '../src/logics/post-visibility'
import worker from '../worker/index'

// These pages define the localized site shell, so silently falling back would hide incomplete locales.
const requiredPages = [
  '[...404].md',
  'articles.md',
  'index.md',
  'notes.md',
  'now.md',
  'photos.md',
  'projects.md',
] as const

function getFluentKeys(source: string) {
  return new Set(
    source
      .split('\n')
      .map(line => line.match(/^(-?[a-z][a-z0-9-]*)\s*=/)?.[1])
      .filter((key): key is string => !!key),
  )
}

function difference(left: Set<string>, right: Set<string>) {
  return [...left].filter(value => !right.has(value)).sort()
}

async function run() {
  const failures: string[] = []
  const configuredLocales = new Set(supportedLocales)
  const localeDirectories = await fg('*', { cwd: 'pages', onlyDirectories: true })
  const languageTags = new Set<string>()

  for (const locale of supportedLocales) {
    const config = localeConfig[locale]
    if (!config.ogLocale)
      failures.push(`${locale}: missing Open Graph locale metadata.`)
    if (!config.languageTag) {
      failures.push(`${locale}: missing BCP 47 language tag.`)
    }
    else {
      try {
        const normalizedTag = new Intl.Locale(config.languageTag).toString().toLowerCase()
        if (languageTags.has(normalizedTag))
          failures.push(`${locale}: duplicate language tag "${config.languageTag}".`)
        languageTags.add(normalizedTag)
      }
      catch {
        failures.push(`${locale}: invalid language tag "${config.languageTag}".`)
      }
    }

    const fallbacks = [...config.messageFallbackLocales] as string[]
    for (const [index, fallback] of fallbacks.entries()) {
      if (!isSupportedLocale(fallback))
        failures.push(`${locale}: unsupported fallback locale "${fallback}".`)
      if (fallback === locale)
        failures.push(`${locale}: locale cannot fall back to itself.`)
      if (fallbacks.indexOf(fallback) !== index)
        failures.push(`${locale}: duplicate fallback locale "${fallback}".`)
    }

    const fluentPath = resolve(`src/locales/${locale}.ftl`)
    if (!await fs.pathExists(fluentPath))
      failures.push(`${locale}: missing ${fluentPath}.`)

    for (const page of requiredPages) {
      const pagePath = resolve(`pages/${locale}/${page}`)
      if (!await fs.pathExists(pagePath))
        failures.push(`${locale}: missing pages/${locale}/${page}.`)
    }
  }

  for (const locale of localeDirectories) {
    if (!configuredLocales.has(locale as SupportedLocale))
      failures.push(`pages/${locale}: locale directory is not registered.`)
  }

  const fluentLocales = (await fg('*.ftl', { cwd: 'src/locales' }))
    .map(file => file.slice(0, -'.ftl'.length))
  for (const locale of fluentLocales) {
    if (!configuredLocales.has(locale as SupportedLocale))
      failures.push(`src/locales/${locale}.ftl: locale file is not registered.`)
  }

  const negotiationCases: Array<{
    acceptLanguage?: string
    cookie?: unknown
    expected: SupportedLocale
    name: string
  }> = [
    {
      name: 'explicit cookie',
      cookie: 'fr',
      acceptLanguage: 'ru;q=1',
      expected: 'fr',
    },
    {
      name: 'regional locale',
      acceptLanguage: 'pt-BR,pt;q=0.9',
      expected: 'pt',
    },
    {
      name: 'quality ordering',
      acceptLanguage: 'en;q=0.5,de;q=0.9',
      expected: 'de',
    },
    {
      name: 'zero quality',
      acceptLanguage: 'ru;q=0,en;q=0.5',
      expected: 'en',
    },
    {
      name: 'invalid quality',
      acceptLanguage: 'fr;q=bogus,de;q=0.5',
      expected: 'de',
    },
    {
      name: 'invalid parameter',
      acceptLanguage: 'de;level=1,es;q=0.8',
      expected: 'es',
    },
    {
      name: 'equal quality order',
      acceptLanguage: 'fr;q=0.8,de;q=0.8',
      expected: 'fr',
    },
    {
      name: 'underscore normalization',
      acceptLanguage: 'pt_BR',
      expected: 'pt',
    },
    {
      name: 'wildcard and rejected locale',
      acceptLanguage: '*,ru;q=0',
      expected: defaultLocale,
    },
    {
      name: 'malformed cookie',
      cookie: '%',
      acceptLanguage: 'ru',
      expected: 'ru',
    },
  ]

  for (const testCase of negotiationCases) {
    const actual = negotiateLocale(testCase.cookie, testCase.acceptLanguage)
    if (actual !== testCase.expected) {
      failures.push(
        `locale negotiation: "${testCase.name}" resolved to "${actual}", `
        + `expected "${testCase.expected}".`,
      )
    }
  }

  if (getPreferredLocale(null) !== defaultLocale)
    failures.push('locale negotiation: missing Accept-Language must use the default locale.')

  const edgePaths = new Set(localeRedirectConfig.path)
  if (!edgePaths.has('/') || !edgePaths.has('/index.html'))
    failures.push('Locale redirects must cover both "/" and "/index.html".')
  if (await fs.pathExists('middleware.ts'))
    failures.push('Locale negotiation belongs in the configured edge handlers.')

  const workerPaths = unstable_readConfig({ config: 'wrangler.jsonc' }).assets?.run_worker_first
  if (!Array.isArray(workerPaths) || workerPaths.length !== edgePaths.size
    || difference(edgePaths, new Set(workerPaths)).length) {
    failures.push('wrangler.jsonc: run_worker_first must match the locale redirect paths.')
  }

  const staticRedirects = await fs.readFile('_redirects', 'utf-8')
  for (const line of staticRedirects.split('\n')) {
    const [source] = line.trim().split(/\s+/)
    if (localeRedirects.has(source))
      failures.push(`_redirects: "${source}" is already handled by locale negotiation.`)
  }

  const edgeCases = [
    {
      url: 'https://example.com/?utm_source=test',
      cookie: 'ru',
      acceptLanguage: 'de',
      expected: 'https://example.com/ru?utm_source=test',
    },
    {
      url: 'https://example.com/index.html?ref=test',
      cookie: undefined,
      acceptLanguage: 'fr-CA,fr;q=0.9',
      expected: 'https://example.com/fr?ref=test',
    },
    {
      url: 'https://example.com/finds/?ref=test&ref=again',
      cookie: 'de',
      acceptLanguage: 'ru',
      expected: 'https://example.com/de/finds?ref=test&ref=again',
    },
    {
      url: 'https://example.com/finds/nobel-prize',
      cookie: '%',
      acceptLanguage: 'ru-RU',
      expected: 'https://example.com/ru/finds/nobel-prize',
    },
    {
      url: 'https://example.com/blog/',
      method: 'HEAD',
      expected: 'https://example.com/en/articles',
    },
  ] satisfies Array<{
    url: string
    cookie?: string
    acceptLanguage?: string
    method?: string
    expected: string
  }>

  const assetResponse = new Response(null, { status: 404 })
  const env = { ASSETS: { fetch: async () => assetResponse } }
  for (const testCase of edgeCases) {
    const headers = new Headers()
    if (testCase.acceptLanguage)
      headers.set('Accept-Language', testCase.acceptLanguage)
    if (testCase.cookie)
      headers.set('Cookie', `site-locale=${testCase.cookie}`)

    const request = new Request(testCase.url, { headers, method: testCase.method })
    const responses = {
      Cloudflare: await worker.fetch(request, env),
      Netlify: localeRedirect(request),
    }
    for (const [platform, response] of Object.entries(responses)) {
      if (response?.status !== 307 || response.headers.get('Location') !== testCase.expected
        || response.headers.get('Cache-Control') !== 'private, no-store'
        || response.headers.get('Vary') !== 'Accept-Language, Cookie') {
        failures.push(`${platform}: expected an uncached 307 from "${testCase.url}" to "${testCase.expected}".`)
      }
    }
  }

  for (const [path, method] of [
    ['/ru/finds', 'GET'],
    ['/finds/missing', 'GET'],
    ['/rss', 'GET'],
    ['/finds', 'POST'],
  ]) {
    const request = new Request(`https://example.com${path}`, { method })
    if (await worker.fetch(request, env) !== assetResponse || localeRedirect(request) !== undefined)
      failures.push(`Locale redirects must pass through ${method} "${path}".`)
  }

  const defaultFluentPath = resolve(`src/locales/${defaultLocale}.ftl`)
  if (await fs.pathExists(defaultFluentPath)) {
    const defaultKeys = getFluentKeys(await fs.readFile(defaultFluentPath, 'utf-8'))

    for (const locale of supportedLocales) {
      const fluentPath = resolve(`src/locales/${locale}.ftl`)
      if (!await fs.pathExists(fluentPath))
        continue

      const keys = getFluentKeys(await fs.readFile(fluentPath, 'utf-8'))
      const missing = difference(defaultKeys, keys)
      const extra = difference(keys, defaultKeys)
      if (missing.length)
        failures.push(`${locale}: missing Fluent keys: ${missing.join(', ')}.`)
      if (extra.length)
        failures.push(`${locale}: extra Fluent keys: ${extra.join(', ')}.`)
    }
  }

  const articleFiles = await fg(`pages/*/${fg.escapePath(contentSourceDirectory)}/*.md`)
  if (!articleFiles.length) {
    failures.push(
      `No content pages found under pages/<locale>/${contentSourceDirectory}/.`,
    )
  }
  const localesBySlug = new Map<string, Set<SupportedLocale>>()

  for (const file of articleFiles) {
    const article = getArticleInfo(file)
    if (!article || article.slug === 'index' || article.slug.startsWith('['))
      continue

    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(article.slug)) {
      failures.push(
        `${file}: article slug "${article.slug}" must be a lowercase kebab-case filename.`,
      )
    }

    const { data } = matter(await fs.readFile(file, 'utf-8'))
    if (data.lang !== article.sourceLocale) {
      failures.push(
        `${file}: "lang" must be "${article.sourceLocale}" to match its locale folder.`,
      )
    }

    const locales = localesBySlug.get(article.slug) || new Set<SupportedLocale>()
    locales.add(article.sourceLocale)
    localesBySlug.set(article.slug, locales)
  }

  const findFiles = await fg(`pages/*/${fg.escapePath(findSourceDirectory)}/*.md`)
  for (const file of findFiles) {
    const find = getFindInfo(file)
    if (!find) {
      failures.push(`${file}: internal finds must live under pages/en/${findSourceDirectory}/.`)
      continue
    }

    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(find.slug))
      failures.push(`${file}: find slug "${find.slug}" must be a lowercase kebab-case filename.`)

    const { data } = matter(await fs.readFile(file, 'utf-8'))
    if (data.lang !== 'en')
      failures.push(`${file}: "lang" must be "en".`)
    if (data.type !== 'find')
      failures.push(`${file}: "type" must be "find".`)
    if (typeof data.title !== 'string' || !data.title.trim())
      failures.push(`${file}: "title" must be a non-empty string.`)
    if (!data.date || Number.isNaN(new Date(data.date).getTime()))
      failures.push(`${file}: "date" must be a valid publication date.`)
    if (data.ai != null && typeof data.ai !== 'boolean')
      failures.push(`${file}: "ai" must be true or omitted.`)

    for (const locale of supportedLocales) {
      const expected = `/${locale}/finds/${find.slug}`
      if (getFindPath(locale, find.slug) !== expected)
        failures.push(`${file}: find path is wrong for "${locale}".`)
    }
  }

  const fallbackCases: Array<{
    target: SupportedLocale
    available: SupportedLocale[]
    expected?: SupportedLocale
  }> = [
    { target: 'pt', available: ['en', 'ru'], expected: 'en' },
    { target: 'pt', available: ['ru'], expected: 'ru' },
    { target: 'pt', available: ['es'], expected: 'es' },
    { target: 'pt', available: ['pt', 'en'], expected: 'pt' },
    { target: 'en', available: ['ru'], expected: 'ru' },
  ]

  for (const testCase of fallbackCases) {
    const actual = getArticleFallbackSource(testCase.target, testCase.available)
    if (actual !== testCase.expected) {
      failures.push(
        `fallback policy: ${testCase.target} with [${testCase.available.join(', ')}] `
        + `resolved to "${actual || 'none'}", expected "${testCase.expected || 'none'}".`,
      )
    }
  }

  try {
    getArticleFallbackSource('pt', ['ru', 'es'])
    failures.push('fallback policy: multiple non-English fallbacks must be rejected as ambiguous.')
  }
  catch {
    // Ambiguity is a content error because array order must not choose the displayed language.
  }

  const visibilityCases: Array<{
    expected: boolean
    frontmatter: Parameters<typeof isPostIndexable>[0]
    name: string
  }> = [
    { name: 'published', frontmatter: { date: '2000-01-01', type: 'note' }, expected: true },
    { name: 'draft', frontmatter: { date: '2000-01-01', type: 'draft' }, expected: false },
    { name: 'hidden', frontmatter: { date: '2000-01-01', type: 'hidden' }, expected: false },
    { name: 'clip', frontmatter: { date: '2000-01-01', type: 'clip' }, expected: false },
    { name: 'no date', frontmatter: { type: 'note' }, expected: false },
    { name: 'combined draft', frontmatter: { date: '2000-01-01', type: 'note+draft' }, expected: false },
    { name: 'noindex', frontmatter: { date: '2000-01-01', robots: 'noindex, follow' }, expected: false },
    { name: 'future', frontmatter: { date: '2999-01-01', type: 'note' }, expected: true },
  ]

  for (const testCase of visibilityCases) {
    const actual = isPostIndexable(testCase.frontmatter)
    if (actual !== testCase.expected) {
      failures.push(
        `article visibility: "${testCase.name}" resolved to ${actual}, expected ${testCase.expected}.`,
      )
    }
  }

  const routabilityCases: Array<{
    expected: boolean
    frontmatter: Parameters<typeof isPostRoutable>[0]
    name: string
  }> = [
    { name: 'published', frontmatter: { date: '2000-01-01', type: 'note' }, expected: true },
    { name: 'combined draft', frontmatter: { date: '2000-01-01', type: 'note+draft' }, expected: true },
    { name: 'hidden draft', frontmatter: { date: '2000-01-01', type: 'draft' }, expected: false },
    { name: 'hidden post', frontmatter: { date: '2000-01-01', type: 'hidden' }, expected: false },
    { name: 'no date post', frontmatter: { type: 'note' }, expected: false },
    { name: 'draft flag', frontmatter: { date: '2000-01-01', draft: true }, expected: false },
  ]

  for (const testCase of routabilityCases) {
    const actual = isPostRoutable(testCase.frontmatter)
    if (actual !== testCase.expected) {
      failures.push(
        `article routability: "${testCase.name}" resolved to ${actual}, expected ${testCase.expected}.`,
      )
    }
  }

  for (const [slug, localeSet] of localesBySlug) {
    const states = getArticleLocaleStates(slug)
    const routableLocales = states.filter(state => state.routable).map(state => state.locale)

    for (const targetLocale of supportedLocales) {
      if (localeSet.has(targetLocale))
        continue

      try {
        const sourceLocale = getArticleFallbackSource(targetLocale, routableLocales)
        if (sourceLocale && !routableLocales.includes(sourceLocale))
          failures.push(`${targetLocale}/${slug}: fallback source "${sourceLocale}" is not routable.`)
      }
      catch (error) {
        failures.push(`${targetLocale}/${slug}: ${(error as Error).message}`)
      }
    }
  }

  const searchPathCases: Array<{
    currentLocale: SupportedLocale
    expected: string
    physicalPath: string
    servedLocales: SupportedLocale[]
  }> = [
    {
      currentLocale: 'fr',
      physicalPath: '/ru/example',
      servedLocales: ['ru', 'fr'],
      expected: '/fr/example',
    },
    {
      currentLocale: 'fr',
      physicalPath: '/ru/example',
      servedLocales: ['ru'],
      expected: '/ru/example',
    },
  ]

  for (const testCase of searchPathCases) {
    const actual = getArticleSearchPath(
      testCase.physicalPath,
      testCase.servedLocales,
      testCase.currentLocale,
    )
    if (actual !== testCase.expected) {
      failures.push(
        `search path: "${testCase.physicalPath}" resolved to "${actual}", `
        + `expected "${testCase.expected}".`,
      )
    }
  }

  for (const [slug, localeSet] of localesBySlug) {
    for (const sourceLocale of localeSet) {
      const servedLocales = getArticleServedLocales(sourceLocale, slug)
      for (const targetLocale of servedLocales) {
        const path = getArticleSearchPath(
          getArticlePath(sourceLocale, slug),
          servedLocales,
          targetLocale,
        )
        if (path !== getArticlePath(targetLocale, slug))
          failures.push(`${sourceLocale}/${slug}: search path is wrong for "${targetLocale}".`)
      }
    }
  }

  if (failures.length) {
    console.error(`i18n check failed with ${failures.length} error(s):`)
    for (const failure of failures)
      console.error(`- ${failure}`)
    process.exitCode = 1
    return
  }

  console.log(
    `i18n check passed: ${supportedLocales.length} locales, `
    + `${basename(defaultFluentPath)} key parity, ${localesBySlug.size} article slug(s).`,
  )
}

run()
