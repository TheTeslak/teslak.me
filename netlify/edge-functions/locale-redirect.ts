import { localeRedirects, redirectToLocale } from '../../src/locales/redirects.ts'

export const config = {
  path: [...localeRedirects.keys()],
  method: ['GET', 'HEAD'],
}

export default redirectToLocale
