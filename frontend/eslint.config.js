import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import react from 'eslint-plugin-react';

export default [
  { ignores: ['dist/**', 'dev-dist/**'] },
  js.configs.recommended,
  {
    files: ['src/**/*.{js,jsx}'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: { ...globals.browser }, parserOptions: { ecmaFeatures: { jsx: true } } },
    plugins: { 'react-hooks': reactHooks, react },
    settings: { react: { version: 'detect' } },
    rules: {
      'react/jsx-uses-vars': 'error',
      'react/jsx-uses-react': 'off',
      'react/jsx-key': 'error',
      'react/jsx-no-target-blank': 'error',
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_|^React$', ignoreRestSiblings: true }],
    },
  },
  {
    // Shared UI, layout, back-office pages and Platform Admin never import engine screens (only the router does).
    files: ['src/shared/**', 'src/layout/**', 'src/pages/**', 'src/platform/**', 'src/offline/**'],
    rules: { 'no-restricted-imports': ['error', { patterns: [{ regex: '(^|/)engines/', message: 'Only App.jsx (the router) may import engine screens.' }] }] },
  },
  { files: ['src/**/*.test.{js,jsx}', 'src/test/**', 'vite.config.js'], languageOptions: { globals: { ...globals.node } } },
];
