/**
 * `[data-copy]` buttons and the author's mail address: copies a value or opens
 * a letter. Delegated across the article action groups.
 */
import { copyText } from './clipboard.ts'

const COPIED_MS = 1500

/** Joined from attributes, not from constants: the minifier would fold those into the address. */
function mailAddress(root: HTMLElement) {
  return [root.dataset.alias, root.dataset.provider].join('@')
}

const timers = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>()

document.addEventListener('click', async (event) => {
  if (!(event.target instanceof Element)) return
  const button = event.target.closest<HTMLElement>('[data-copy], [data-subject]')
  if (!button) return
  const mail = button.closest<HTMLElement>('[data-alias]')

  if (button.hasAttribute('data-subject')) {
    if (!mail) return
    const subject = encodeURIComponent(button.dataset.subject ?? '')
    window.location.href = `mailto:${mailAddress(mail)}${subject && `?subject=${subject}`}`
    return
  }

  const value = button.dataset.copy || (mail ? mailAddress(mail) : '')
  if (!(await copyText(value))) {
    // Clipboard denied: show the value itself, so the reader can still take it.
    const label = button.querySelector<HTMLElement>('[data-copy-label]')
    if (label) label.textContent = value
    return
  }
  const status = button.querySelector<HTMLElement>('[data-copy-status]')
  button.classList.add('is-copied')
  if (status) status.textContent = status.dataset.copyStatus ?? ''
  clearTimeout(timers.get(button))
  timers.set(
    button,
    setTimeout(() => {
      button.classList.remove('is-copied')
      if (status) status.textContent = ''
    }, COPIED_MS),
  )
})
