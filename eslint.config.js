import antfu from '@antfu/eslint-config'

// Prettier owns formatting (see .prettierrc.json), so every stylistic rule is
// off here — ESLint is only asked about correctness. Keeping both opinionated
// about whitespace would mean two tools fighting over the same lines.
export default antfu({
  stylistic: false,
  formatters: false,
  astro: true,
  typescript: true,
  jsonc: false,
  yaml: false,
  markdown: false,
  // Tests run under node:test and Playwright Test; there is no Vitest here.
  test: false,
  ignores: [
    'dist',
    'public',
    'src/assets',
    '.astro',
    'data/sources-cache.json',
    '.claude',
    '!tests/dist',
    '!tests/dist/**',
  ],
})
  .append({
    // `unknown` plus a check, or the library's own type (hast, mdast,
    // mdast-util-from-markdown); `any` switches the compiler off silently.
    files: ['**/*.ts', '**/*.astro'],
    rules: { 'ts/no-explicit-any': 'error' },
  })
  .append({
    files: ['**/*.astro'],
    rules: {
      // Two things in an .astro frontmatter block are invisible to ESLint but
      // not to the compiler or to `astro check`, which already reports both
      // properly: ambient types from `astro/client` (ImageMetadata, …), and the
      // `Props` interface, which the compiler reads without anyone referencing
      // it.
      'no-undef': 'off',
      'no-unused-vars': 'off',
      'unused-imports/no-unused-vars': [
        'error',
        { args: 'after-used', argsIgnorePattern: '^_', varsIgnorePattern: '^(_|Props$)' },
      ],
    },
  })
  .append({
    // Browser code: the scripts and every `<script>` of an .astro file (which
    // the Astro plugin lints as a virtual `<file>.astro/<n>_<n>.ts`). Fluent
    // reads .ftl files from disk, so the server-only modules must not leak in.
    files: ['src/scripts/**', 'src/search/**', '**/*.astro/*.ts', '**/*.astro/*.js'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['~/utils/i18n', '**/utils/i18n', '**/utils/i18n.ts'],
              message: 'Server-only (Fluent). Paths are in ~/utils/locale-paths.',
            },
            { group: ['**/locales/messages', '**/locales/messages.ts'], message: 'Server-only.' },
            { group: ['node:*'], message: 'Browser code cannot use Node built-ins.' },
          ],
        },
      ],
    },
  })
  .append({
    // node:test files load their fixtures (content, dist/) at module scope.
    files: ['tests/**'],
    rules: { 'antfu/no-top-level-await': 'off' },
  })
