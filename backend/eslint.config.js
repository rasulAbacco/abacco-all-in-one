import js from '@eslint/js';

const nodeGlobals = { process: 'readonly', Buffer: 'readonly', console: 'readonly', setTimeout: 'readonly', clearTimeout: 'readonly', setInterval: 'readonly', clearInterval: 'readonly', URL: 'readonly', Intl: 'readonly', fetch: 'readonly', AbortController: 'readonly', structuredClone: 'readonly', setImmediate: 'readonly', queueMicrotask: 'readonly' };

export default [
  { ignores: ['generated/**', 'storage/**', 'node_modules/**'] },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: nodeGlobals },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', ignoreRestSiblings: true }],
      'no-console': 'off',
      // Locked rule: a feature may only use its own repository (no cross-feature data access).
      'no-restricted-imports': ['error', { patterns: [{ regex: '^\\.\\./.*\\.repository\\.js$', message: 'Use the other feature\'s service, not its repository.' }] }],
    },
  },
  {
    // Locked rule: the shared core, platform admin, sync and jobs never import engines (engines plug in via hooks/registries).
    files: ['src/core/**/*.js', 'src/platform/**/*.js', 'src/shared/**/*.js', 'src/sync/**/*.js', 'src/jobs/**/*.js', 'src/sockets/**/*.js'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [
        { regex: '(^|/)engines/', message: 'Core must not import engines. Register a hook, widget, job or snapshot section instead.' },
        { regex: '^\\.\\./.*\\.repository\\.js$', message: 'Use the other feature\'s service, not its repository.' },
      ] }],
    },
  },
];
