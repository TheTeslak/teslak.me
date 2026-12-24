// Fold Latin accents for existing links, then recompose other scripts so
// letters such as й and ё survive the decomposition intact.
export function slugify(text: string): string {
  const words = text
    .normalize('NFD')
    .replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
    .normalize('NFC')
    .toLowerCase()
    .match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}]*/gu)

  const slug = words?.join('-') ?? ''
  return /^\d/.test(slug) ? `_${slug}` : slug
}
