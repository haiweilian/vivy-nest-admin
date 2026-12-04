import { CheckOutlined, LeftOutlined, QuestionCircleOutlined, RightOutlined } from '@ant-design/icons'
import { Button, Input, Space } from 'antd'
import { useState } from 'react'
import type { AgentQuestionPart, ChatQuestionAnswer } from '@/apis/ai/chat'
import './composer.less'

interface Props {
  question: AgentQuestionPart
  busy: boolean
  onAnswer: (answers: ChatQuestionAnswer[]) => void
  onStop: () => void
}

/** 逐题选择或填写答案，答齐后提交。 */
export default function ComposerQuestion({ question, busy, onAnswer, onStop }: Props) {
  const [index, setIndex] = useState(0)
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({})
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const { questions } = question
  const current = questions[index]
  const draft = drafts[current.id] ?? ''
  const hasCustomAnswer = Boolean(draft.trim())
  const selected = hasCustomAnswer ? undefined : selectedOptions[current.id]
  const answers = questions.map(({ id }) => ({ id, content: drafts[id]?.trim() || selectedOptions[id] || '' }))
  const answered = answers.filter(({ content }) => content).length

  const advance = () => {
    if (index < questions.length - 1) {
      setIndex(index + 1)
    } else {
      const unanswered = answers.findIndex(({ id, content }) => id !== current.id && !content)
      if (unanswered !== -1) setIndex(unanswered)
    }
  }

  const choose = (option: string) => {
    if (busy || hasCustomAnswer || !option.trim()) return

    setSelectedOptions({ ...selectedOptions, [current.id]: option.trim() })
    advance()
  }

  return (
    <section className="chat-composer-interaction" aria-label="回答问题" aria-busy={busy}>
      <div className="chat-interaction-header">
        <span className="chat-interaction-heading">
          <span className="chat-interaction-icon">
            <QuestionCircleOutlined />
          </span>
          需要你回答
        </span>
        {questions.length > 1 ? (
          <Space size={4} className="chat-question-navigation">
            <Button
              type="text"
              size="small"
              aria-label="上一题"
              icon={<LeftOutlined />}
              disabled={busy || index === 0}
              onClick={() => setIndex(index - 1)}
            />
            <span aria-live="polite">
              {index + 1} / {questions.length}
            </span>
            <Button
              type="text"
              size="small"
              aria-label="下一题"
              icon={<RightOutlined />}
              disabled={busy || index === questions.length - 1}
              onClick={() => setIndex(index + 1)}
            />
          </Space>
        ) : null}
      </div>

      <p className="chat-question-content" aria-live="polite">
        {current.content}
      </p>
      <div className="chat-question-options">
        {Array.from(new Set(current.options)).map((option) => (
          <Button
            key={option}
            block
            aria-pressed={selected === option}
            color={selected === option ? 'primary' : 'default'}
            variant={selected === option ? 'filled' : 'outlined'}
            icon={selected === option ? <CheckOutlined /> : undefined}
            disabled={busy || hasCustomAnswer}
            onClick={() => choose(option)}
          >
            {option}
          </Button>
        ))}
      </div>
      <Input
        allowClear
        aria-label="自定义答案"
        placeholder="输入自定义答案"
        value={draft}
        maxLength={32000}
        disabled={busy}
        suffix={<span>{hasCustomAnswer ? <CheckOutlined aria-label="已选用自定义答案" /> : null}</span>}
        onChange={(event) => setDrafts({ ...drafts, [current.id]: event.target.value })}
        onPressEnter={(event) => {
          if (!busy && hasCustomAnswer && !event.nativeEvent.isComposing) advance()
        }}
      />
      <div className="chat-interaction-actions">
        <Button type="text" size="small" disabled={busy} onClick={onStop}>
          停止回复
        </Button>
        <Button
          type="primary"
          loading={busy}
          disabled={answered !== questions.length}
          onClick={() => onAnswer(answers)}
        >
          {questions.length > 1 ? `提交回答（${answered}/${questions.length}）` : '提交回答'}
        </Button>
      </div>
    </section>
  )
}
