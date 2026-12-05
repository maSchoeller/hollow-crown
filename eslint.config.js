import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';

const layer = (from, forbidden, packages = []) => ({
  files: [`src/${from}/**/*.{ts,tsx}`],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          ...[...forbidden, 'devtools'].map((f) => ({ group: [`**/${f}/**`, `**/${f}`], message: `${from} must not import ${f} (layer rule, concept/10 §2)` })),
          ...packages.map((p) => ({ group: [p, `${p}/**`], message: `${from} must not import ${p} (pure core, concept/10 §2)` })),
        ],
      },
    ],
  },
});

export default tseslint.config(
  { ignores: ['dist', 'dist-perf', 'coverage', 'node_modules', 'public/assets', 'dev-dist', 'playwright-report', 'test-results', 'concept', 'art'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: {
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/no-non-null-assertion': 'off',
    },
  },
  layer('core', ['content', 'render', 'ui', 'app', 'input', 'persistence', 'i18n', 'platform'], ['@babylonjs/*', 'preact', '@preact/*']),
  layer('content', ['render', 'ui', 'app', 'input', 'persistence']),
  layer('render', ['ui', 'app', 'persistence']),
  layer('ui', ['render', 'app']),
  // architecture §3: worker ← core, content; it loads pack content through virtual:hc-packs, never through src/packs
  layer('worker', ['render', 'ui', 'app', 'input', 'persistence', 'i18n', 'platform', 'packs'], ['@babylonjs/*', 'preact', '@preact/*']),
  // architecture §5.1: packs ← content (loading, cache, progress); persistence ← core (types), content (ids: renames for migrations)
  layer('packs', ['core', 'render', 'ui', 'app', 'input', 'persistence', 'i18n', 'worker'], ['@babylonjs/*', 'preact', '@preact/*']),
  layer('persistence', ['render', 'ui', 'app', 'input', 'packs', 'i18n', 'worker', 'platform'], ['@babylonjs/*', 'preact', '@preact/*']),
  // Testlabor (pnpm lab, __hc.lab): lab ← core, content; the app's dev hooks and tools/lab.ts call it, never the other way round
  layer('lab', ['render', 'ui', 'app', 'input', 'persistence', 'packs', 'i18n', 'worker', 'platform'], ['@babylonjs/*', 'preact', '@preact/*']),
  // dev tools (page lab.html, never in the build): nothing of the game may import them
  {
    files: ['src/app/**/*.{ts,tsx}', 'src/input/**/*.{ts,tsx}', 'src/i18n/**/*.{ts,tsx}', 'src/platform/**/*.{ts,tsx}', 'src/main.tsx'],
    rules: { 'no-restricted-imports': ['error', { patterns: [{ group: ['**/devtools/**', '**/devtools'], message: 'the game must not import dev tools (src/devtools is dev-only, not part of the build)' }] }] },
  },
  // src/devtools: may import preact, src/lab and (types only) src/core; nothing of the game itself.
  // 'ui' is not in the list: the lab has its own src/devtools/lab/ui (shared components). The game's src/ui is fenced per file depth:
  // from a file `depth` folders below src/devtools/lab, the relative path to src/ui climbs `depth + 2` levels.
  // Every devtools folder gets the fence below; the lab has its own `ui`, so there the game's `src/ui` is fenced per file depth (0 to 8),
  // any other folder under src/devtools may not import a `ui` at all.
  ...[null, 0, 1, 2, 3, 4, 5, 6, 7, 8].map((depth) => ({
    files: depth === null ? ['src/devtools/**/*.{ts,tsx}'] : [`src/devtools/lab/${'*/'.repeat(depth)}*.{ts,tsx}`],
    ...(depth === null ? { ignores: ['src/devtools/lab/**'] } : {}),
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            ...['content', 'render', 'app', 'input', 'persistence', 'packs', 'i18n', 'worker', 'platform'].map((f) => ({ group: [`**/${f}/**`, `**/${f}`], message: `devtools must not import ${f}` })),
            depth === null
              ? { group: ['**/ui', '**/ui/**'], message: 'devtools must not import ui (the game)' }
              : { group: [`${'../'.repeat(depth + 2)}ui`, `${'../'.repeat(depth + 2)}ui/**`], message: 'devtools must not import ui (the game); use the own ui folder of the lab' },
            { group: ['@babylonjs/*', '@babylonjs/**'], message: 'devtools: no Babylon' },
            { group: ['**/core/**', '**/core'], allowTypeImports: true, message: 'devtools may import types only from src/core' },
          ],
        },
      ],
    },
  })),
  {
    files: ['src/core/**/*.ts'],
    rules: {
      'no-restricted-globals': ['error', 'window', 'document', 'navigator', 'localStorage'],
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Use the seeded RNG in state (concept/10 §4).' },
        { object: 'Date', property: 'now', message: 'No wall clock in core (concept/10 §4).' },
      ],
    },
  },
);
