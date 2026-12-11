import { defineConfig } from 'taze'

export default defineConfig({
  mode: 'latest',
  recursive: true,
  // 当前 typescript-eslint 仍依赖 TypeScript 6 的 JavaScript API。
  exclude: ['typescript@>=7'],
  // ropperjs v2 重写为 Web Components 且移除了 CSS，react-cropper 又硬依赖 ^1.5.13，只能跟在 v1 分支上
  packageMode: {
    cropperjs: 'minor',
  },
})
