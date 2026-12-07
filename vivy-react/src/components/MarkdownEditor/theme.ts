import { theme } from 'antd'
import { createContext, useMemo, type CSSProperties } from 'react'

type MarkdownThemeStyle = CSSProperties & Record<`--tt-${string}`, string>

/** 将编辑器的主题变量传给挂在 body 下的 Tiptap 弹层。 */
export const MarkdownThemeContext = createContext<MarkdownThemeStyle | undefined>(undefined)

/** 把当前 Ant Design 主题的主色和派生色映射为 Tiptap 的 CSS 变量。 */
export function useMarkdownTheme(): MarkdownThemeStyle {
  const { token } = theme.useToken()

  return useMemo(
    () => ({
      '--tt-brand-color-50': token.colorPrimaryBg,
      '--tt-brand-color-100': token.colorPrimaryBg,
      '--tt-brand-color-200': token.colorPrimaryBgHover,
      '--tt-brand-color-300': token.colorPrimaryTextHover,
      '--tt-brand-color-400': token.colorPrimary,
      '--tt-brand-color-500': token.colorPrimary,
      '--tt-brand-color-600': token.colorPrimaryHover,
      '--tt-brand-color-700': token.colorPrimaryActive,
      '--tt-brand-color-800': token.colorPrimaryBgHover,
      '--tt-brand-color-900': token.colorPrimaryBg,
      '--tt-brand-color-950': token.colorPrimaryBg,
      '--tt-cursor-color': token.colorPrimary,
      '--tt-selection-color': 'color-mix(in srgb, var(--tt-cursor-color) 24%, transparent)',
    }),
    [token]
  )
}
