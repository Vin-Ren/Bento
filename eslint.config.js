import js from '@eslint/js';
import ts from 'typescript-eslint';
import svelte from 'eslint-plugin-svelte';
import prettier from 'eslint-config-prettier';
import globals from 'globals';

/** @type {import('eslint').Linter.Config[]} */
export default [
  js.configs.recommended,
  ...ts.configs.recommended,
  ...svelte.configs['flat/recommended'],
  prettier,
  ...svelte.configs['flat/prettier'],
  {
    languageOptions: {
      globals: { ...globals.browser, ...globals.node }
    }
  },
  {
    files: ['**/*.svelte'],
    languageOptions: { parserOptions: { parser: ts.parser } }
  },
  {
    // §R4 guardrail: a tool's spec.ts must import TYPES ONLY. Pulling process.ts
    // or a processing lib into a spec drags it into the eager landing bundle.
    files: ['src/lib/tools/*/spec.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['./process', './process.ts', '*/process', 'pdf-lib', 'pdfjs-dist', 'fflate'],
              message:
                'spec.ts must import types only — keep processing code out of the eager glob.'
            }
          ]
        }
      ]
    }
  },
  {
    ignores: ['build/', '.svelte-kit/', 'package/', 'reference/', 'static/', 'scripts/']
  }
];
