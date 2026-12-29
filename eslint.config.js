import config from '@internal/eslint-config'

/** @type {import('eslint').Linter.Config[]} */
export default [
  ...config,
  {
    ignores: [
      '**/out/',
      '**/dist/',
      '**/coverage/',
      '**/.vitest/',
      '**/logs/',
      '**/public/',
      '**/assets/',
      '**/.umi/',
      '**/.umi-production/',
      '**/.vitepress/cache/',
    ],
  },
]
