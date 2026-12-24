/**
 * The one clipboard writer every copy site uses. Clipboard access may be absent or denied;
 * never report success on failure.
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}
