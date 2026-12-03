// `npm run lint`: acusa nomes usados sem import/declaração e imports quebrados.
import globals from 'globals';

export default [
  { ignores: ['dist/', 'release/', 'node_modules/', 'tools/'] },
  {
    files: ['src/**/*.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: { ...globals.browser } },
    rules: {
      'no-undef': 'error',
      'no-unused-vars': ['warn', { args: 'none', varsIgnorePattern: '^_' }],
      'no-redeclare': 'error',
      'no-dupe-keys': 'error',
      'no-unreachable': 'warn',
    },
  },
];
