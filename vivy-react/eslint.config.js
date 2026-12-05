import react from '@internal/eslint-config/react'

/** @type {import('eslint').Linter.Config[]} */
export default [
  ...react,
  {
    ignores: ['**/dist/', '**/.umi/', '**/.umi-production/'],
  },
  {
    // 官方模板保留 React 18 兼容接口和现有的编辑器状态同步方式。
    files: ['**/MarkdownEditor/SimpleEditor/**/*.{ts,tsx}'],
    rules: {
      '@eslint-react/no-array-index-key': 'off',
      '@eslint-react/no-clone-element': 'off',
      '@eslint-react/no-context-provider': 'off',
      '@eslint-react/no-forward-ref': 'off',
      '@eslint-react/no-use-context': 'off',
      '@eslint-react/set-state-in-effect': 'off',
      '@eslint-react/static-components': 'off',
      '@eslint-react/web-api-no-leaked-event-listener': 'off',
      '@eslint-react/web-api-no-leaked-resize-observer': 'off',
      'react-hooks/refs': 'off',
      'react-hooks/set-state-in-effect': 'off',
      'react-hooks/use-memo': 'off',
    },
  },
]
