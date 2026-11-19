import { redirectToLocale } from '../src/locales/redirects.ts'

interface Env {
  ASSETS: {
    fetch: (request: Request | string) => Promise<Response>
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    return redirectToLocale(request) ?? env.ASSETS.fetch(request)
  },
}
