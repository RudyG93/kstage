import { defineConfig, globalIgnores } from 'eslint/config'
import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTs from 'eslint-config-next/typescript'
import jsxA11y from 'eslint-plugin-jsx-a11y'

// eslint-config-next already registers the jsx-a11y plugin.
// We spread only the rules from the recommended config to avoid redefining the plugin.
const jsxA11yRules = jsxA11y.flatConfigs.recommended.rules

const freshCaches = {
  name: 'next/cache',
  importNames: ['unstable_cache'],
  message: 'Utiliser sharedCache (@/lib/cache) : neuf à chaque mise en ligne.',
}

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      ...jsxA11yRules,
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'react/jsx-key': 'error',
    },
  },
  // Sens unique : app → components → lib. `lib` ne connaît jamais l'interface,
  // sinon les imports se mordent la queue (cf. docs/CODE_GUIDE.md).
  {
    files: ['src/lib/**/*.{ts,tsx}'],
    ignores: ['src/lib/cache.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [freshCaches],
          patterns: [
            {
              group: ['@/components/*', '@/app/*'],
              message: 'src/lib ne doit importer ni components ni app (voir docs/CODE_GUIDE.md).',
            },
          ],
        },
      ],
    },
  },
  // Un seul lien pour tout le site : le nôtre ne charge pas chaque page d'avance.
  {
    files: ['src/{app,components}/**/*.tsx'],
    ignores: ['src/components/ui/link.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        { name: 'next/link', message: 'Utiliser @/components/ui/link.' },
        freshCaches,
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    '.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
  ]),
])

export default eslintConfig
