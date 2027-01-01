import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', 'dist-e2e', 'dist-captures', 'playwright-report', 'test-results', '.vercel', 'public/mockServiceWorker.js', 'coverage']),
  {
    files: ['scripts/**/*.mjs'],
    languageOptions: {
      globals: globals.node,
    },
  },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      ...tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.browser,
    },
    rules: {
      'no-restricted-globals': [
        'error',
        {
          name: 'localStorage',
          message:
            "L'utilisation de localStorage est interdite (règle de sécurité EduManage).",
        },
        {
          name: 'sessionStorage',
          message:
            "L'utilisation de sessionStorage est interdite (règle de sécurité EduManage).",
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "MemberExpression[object.name='window'][property.name=/^(localStorage|sessionStorage)$/]",
          message:
            "L'utilisation de window.localStorage/window.sessionStorage est interdite.",
        },
        {
          selector:
            "MemberExpression[object.name='globalThis'][property.name=/^(localStorage|sessionStorage)$/]",
          message:
            "L'utilisation de globalThis.localStorage/globalThis.sessionStorage est interdite.",
        },
      ],
    },
  },
  // Taille maximale du code : voir docs/regles-de-code.md
  {
    files: ['**/*.{ts,tsx}'],
    ignores: ['src/api/generated/**'],
    rules: {
      'max-lines': ['error', { max: 300, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 200, skipBlankLines: true, skipComments: true }],
    },
  },
  {
    // Un bloc « describe » regroupe des tests indépendants : seul le fichier est limité
    files: ['**/*.test.{ts,tsx}', 'e2e/**/*.ts'],
    rules: { 'max-lines-per-function': 'off' },
  },
])
