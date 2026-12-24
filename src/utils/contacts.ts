/**
 * How to reach the author. The mail address stays in two parts: the pages carry
 * them in separate attributes, and src/scripts/copy-actions.ts joins them on a
 * click, so no built file holds an address a harvester could match.
 */
export const mailUser = 'Teslak'
export const mailHost = 'proton.me'

export const telegramUrl = 'https://t.me/Teslak'

/** Written in Russian, so only the Russian pages offer it. */
export const telegramChannel = { url: 'https://t.me/Tes404', name: '@Tes404', locale: 'ru' }

/** The id of the address in the home page's content (src/content/pages/<locale>/home.md). */
export const mailAnchor = 'email'
