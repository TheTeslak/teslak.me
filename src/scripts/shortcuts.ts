/**
 * The one answer to "may a document-level key handler act on this key now?".
 *
 * Every global shortcut (←/→ sections, ↑/↓/F5 art, ⌘K and type-to-search)
 * and every non-modal Escape (search, glossary note, language menu) asks here
 * instead of keeping its own idea of "is the reader typing?". Never, for any
 * of them:
 *
 * - while a modal is open — the modal stack owns the keyboard then;
 * - mid-IME composition (the key belongs to the composition);
 * - for a key a control already handled (`defaultPrevented`).
 *
 * The rest depends on the shortcut and is passed in.
 */
import { isAnyModalOpen } from './modal-stack.ts'

/** Native and ARIA controls keep their own keys (Space, letters for type-ahead…). */
const CONTROL =
  'a[href], button, input, select, textarea, summary, [contenteditable]:not([contenteditable="false"]), [role="button"], [role="link"], [role="menuitem"], [role="option"], [role="slider"], [role="tab"], [role="checkbox"], [role="switch"], [role="combobox"], [role="textbox"]'

export interface ShortcutOptions {
  /**
   * Which modifiers the shortcut may be pressed with; any other held modifier
   * means the key belongs to the browser (Alt+← is Back).
   * - `none` (default): no Alt, Ctrl, Meta or Shift.
   * - `text`: Shift only, as when typing a character.
   * - `primary`: Ctrl or Meta must be held (⌘K / Ctrl+K).
   * - `any`: modifiers are not looked at (Escape).
   */
  modifiers?: 'none' | 'text' | 'primary' | 'any'
  /**
   * Where focus may be.
   * - `anywhere` (default).
   * - `outside-text`: not in a text field or editable region (←/→/↑/↓).
   * - `outside-controls`: not on any control, which may use the key itself
   *   (type-to-search).
   */
  focus?: 'anywhere' | 'outside-text' | 'outside-controls'
}

function isTextTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target.isContentEditable
  )
}

function modifiersAllowed(event: KeyboardEvent, modifiers: ShortcutOptions['modifiers']) {
  switch (modifiers) {
    case 'any':
      return true
    case 'primary':
      return event.ctrlKey || event.metaKey
    case 'text':
      return !(event.ctrlKey || event.metaKey || event.altKey)
    default:
      return !(event.ctrlKey || event.metaKey || event.altKey || event.shiftKey)
  }
}

function focusAllowed(event: KeyboardEvent, focus: ShortcutOptions['focus']) {
  if (focus === 'outside-text') return !isTextTarget(event.target)
  if (focus === 'outside-controls')
    return !(event.target instanceof Element && event.target.closest(CONTROL))
  return true
}

export function mayFireShortcut(event: KeyboardEvent, options: ShortcutOptions = {}) {
  if (event.defaultPrevented || event.isComposing || isAnyModalOpen()) return false
  return modifiersAllowed(event, options.modifiers) && focusAllowed(event, options.focus)
}

/** Escape for something non-modal (a search field, a note, a menu) to close itself. */
export function isDismissKey(event: KeyboardEvent) {
  return event.key === 'Escape' && mayFireShortcut(event, { modifiers: 'any' })
}
