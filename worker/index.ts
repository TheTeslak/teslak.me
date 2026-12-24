/**
 * The site's host: Cloudflare Workers with static assets. Addresses under a
 * locale and the asset folders never reach this code (`run_worker_first` in
 * `wrangler.jsonc`); the platform serves them, with the nearest `404.html`.
 * Here a neutral address (src/locales/redirects.ts) becomes a page in the
 * visitor's locale. Link previews get the default locale's HTML directly.
 */
import { neutralTarget } from '../src/locales/redirects.ts'

export interface Env {
  ASSETS: {
    fetch: (request: Request | string) => Promise<Response>
  }
}

const previewBot =
  /\b(?:TelegramBot|Twitterbot|facebookexternalhit|LinkedInBot|WhatsApp|SkypeUriPreview|Discordbot|Slackbot-LinkExpanding)\b/i

/** The answer depends on per-visitor headers: never stored, never shared. */
const PER_VISITOR = {
  'Cache-Control': 'private, no-store',
  Vary: 'Accept-Language, Cookie, User-Agent',
}

function redirect(url: URL) {
  return new Response(null, { status: 307, headers: { ...PER_VISITOR, Location: url.toString() } })
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const preview = previewBot.test(request.headers.get('User-Agent') ?? '')
    const { method } = request
    // A shared preview must not depend on the crawler's language or cookies.
    const target = neutralTarget(preview ? new Request(request.url, { method }) : request)
    if (!target) return env.ASSETS.fetch(request)

    if (target.isAlias) {
      if (!preview) return redirect(target.url)
    } else {
      // Files at the root and the `_redirects` rules win over a page of that name.
      const asset = await env.ASSETS.fetch(request)
      if (asset.status !== 404) return asset
    }

    const page = await env.ASSETS.fetch(new Request(target.url, { method }))
    if (page.status === 200 && !preview) return redirect(target.url)
    // Stream the original HTML (including its Open Graph tags) or localized 404.
    const response = new Response(page.body, page)
    response.headers.set('Cache-Control', PER_VISITOR['Cache-Control'])
    response.headers.append('Vary', PER_VISITOR.Vary)
    return response
  },
}
