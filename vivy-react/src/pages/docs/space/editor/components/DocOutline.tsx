import { useEffect, useRef, useState } from 'react'

interface OutlineItem {
  key: string
  level: number
  text: string
}

interface DocOutlineProps {
  scrollRef: React.RefObject<HTMLElement | null>
}

const headingSelector = '.markdown-content :is(h1, h2, h3, h4, h5, h6)'

const DocOutline: React.FC<DocOutlineProps> = ({ scrollRef }) => {
  const [outline, setOutline] = useState<OutlineItem[]>([])
  const [activeIndex, setActiveIndex] = useState(0)
  const jumpTopRef = useRef<number | undefined>(undefined)
  const firstLevel = Math.min(...outline.map(({ level }) => level))

  /** 从正文渲染结果读取标题，编辑时也能同步大纲。 */
  useEffect(() => {
    const container = scrollRef.current
    if (!container) return

    let frame = 0
    let headings: HTMLElement[] = []
    const updateActive = () => {
      frame = 0
      // 跳转时保持点击项高亮，避免途经的标题覆盖当前选择。
      if (jumpTopRef.current !== undefined) {
        if (Math.abs(container.scrollTop - jumpTopRef.current) < 1) jumpTopRef.current = undefined
        return
      }
      const top = container.getBoundingClientRect().top + 80
      const index = headings.findLastIndex((heading) => heading.getBoundingClientRect().top <= top)
      setActiveIndex(Math.max(index, 0))
    }
    const updateHeadings = () => {
      headings = Array.from(container.querySelectorAll<HTMLElement>(headingSelector))
      const occurrences = new Map<string, number>()
      const items = headings.map((heading) => {
        const level = Number(heading.tagName[1])
        const text = heading.textContent?.trim() || '未命名标题'
        const label = `${level}:${text}`
        const count = (occurrences.get(label) ?? 0) + 1
        occurrences.set(label, count)
        return { key: `${label}:${count}`, level, text }
      })
      setOutline((previous) =>
        previous.length === items.length && items.every(({ key }, index) => previous[index].key === key)
          ? previous
          : items
      )
      if (!frame) frame = window.requestAnimationFrame(updateActive)
    }
    const handleScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(updateActive)
    }
    const handleScrollEnd = () => {
      if (jumpTopRef.current === undefined) return
      window.cancelAnimationFrame(frame)
      frame = 0
      jumpTopRef.current = undefined
    }
    const observer = new MutationObserver(updateHeadings)
    observer.observe(container, { childList: true, subtree: true, characterData: true })
    container.addEventListener('scroll', handleScroll, { passive: true })
    container.addEventListener('scrollend', handleScrollEnd)
    updateHeadings()
    return () => {
      observer.disconnect()
      container.removeEventListener('scroll', handleScroll)
      container.removeEventListener('scrollend', handleScrollEnd)
      window.cancelAnimationFrame(frame)
      jumpTopRef.current = undefined
    }
  }, [scrollRef])

  /** 在正文滚动区定位标题，保留当前编辑状态。 */
  const handleJump = (index: number) => {
    const container = scrollRef.current
    const heading = container?.querySelectorAll<HTMLElement>(headingSelector)[index]
    if (!container || !heading) return
    const offset = heading.getBoundingClientRect().top - container.getBoundingClientRect().top
    const top = Math.max(
      0,
      Math.min(container.scrollTop + offset - 56, container.scrollHeight - container.clientHeight)
    )
    jumpTopRef.current = Math.abs(container.scrollTop - top) < 1 ? undefined : top
    container.scrollTo({ top, behavior: 'smooth' })
    setActiveIndex(index)
  }

  if (outline.length === 0) {
    return <div className="docs-outline-empty">暂无大纲</div>
  }

  return (
    <ul className="docs-outline">
      {outline.map(({ key, level, text }, index) => (
        <li key={key}>
          <button
            type="button"
            className="docs-outline-item"
            aria-current={activeIndex === index ? 'location' : undefined}
            style={{ paddingInlineStart: 10 + (level - firstLevel) * 12 }}
            onClick={() => handleJump(index)}
            title={text}
          >
            {text}
          </button>
        </li>
      ))}
    </ul>
  )
}

export default DocOutline
