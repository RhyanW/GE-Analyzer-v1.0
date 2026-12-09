import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';

export default tseslint.config(
    { ignores: ['dist', 'node_modules'] },
    {
        files: ['**/*.{ts,tsx}'],
        extends: [js.configs.recommended, ...tseslint.configs.recommended],
        languageOptions: { ecmaVersion: 2022, globals: globals.browser },
        plugins: { 'react-hooks': reactHooks },
        rules: {
            'react-hooks/rules-of-hooks': 'error',
            'react-hooks/exhaustive-deps': 'warn',
            // The Wiki and Wise Old Man APIs return loosely shaped JSON; `any` at those edges is deliberate
            '@typescript-eslint/no-explicit-any': 'off',
            '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' }],
        },
    },
    {
        files: ['public/sw.js'],
        extends: [js.configs.recommended],
        languageOptions: { globals: globals.serviceworker },
    },
    {
        files: ['scripts/**/*.mjs', 'eslint.config.js'],
        extends: [js.configs.recommended],
        // smoke.mjs also runs code in the page through page.evaluate
        languageOptions: { globals: { ...globals.node, ...globals.browser } },
    },
);
