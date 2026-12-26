import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { Button, Input } from 'antd'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

import { apiClient } from '../api'
import {
  AssistantNotConfiguredError,
  streamAssistantChat,
} from '../api/assistant'
import { useIsMobile } from '../hooks/useIsMobile'
import type { AssistantStatusResponse } from '../types/assistant'
import { toHistory } from './assistant/history'
import type { Message } from './assistant/history'

const SUGGESTIONS = [
  '지금 순자산과 구성을 요약해줘',
  '55세 전에 쓸 수 있는 브릿지 자금은 얼마야?',
  '최근 12개월 배당은 월평균 얼마였어?',
  '보유 종목 중 비중이 큰 상위 5개를 알려줘',
]

function ToolChips({ tools }: { tools: string[] }) {
  if (tools.length === 0) return null
  return (
    <div
      data-testid="assistant-tools"
      style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 6 }}
    >
      {tools.map((label, i) => (
        <span
          key={`${label}-${i}`}
          className="mono"
          style={{
            fontSize: 10,
            padding: '2px 6px',
            borderRadius: 999,
            background: 'var(--accent-dim)',
            color: 'var(--accent-hi)',
          }}
        >
          조회 · {label}
        </span>
      ))}
    </div>
  )
}

function Bubble({ message }: { message: Message }) {
  const isUser = message.role === 'user'
  return (
    <div
      data-testid={`assistant-message-${message.role}`}
      style={{
        alignSelf: isUser ? 'flex-end' : 'stretch',
        maxWidth: isUser ? '80%' : '100%',
        padding: '10px 14px',
        borderRadius: 'var(--radius-sm)',
        background: isUser ? 'var(--card-hi)' : 'transparent',
        border: isUser ? 'none' : '1px solid var(--border)',
        fontSize: 14,
        lineHeight: 1.6,
        overflowX: 'auto',
      }}
    >
      {!isUser && <ToolChips tools={message.tools} />}
      {isUser ? (
        <div style={{ whiteSpace: 'pre-wrap' }}>{message.content}</div>
      ) : (
        <div className="assistant-markdown">
          <Markdown remarkPlugins={[remarkGfm]}>{message.content}</Markdown>
        </div>
      )}
      {message.pending && message.content === '' && (
        <div className="muted" style={{ fontSize: 12 }}>
          {message.tools.length > 0 ? '데이터를 보고 있어요…' : '생각 중…'}
        </div>
      )}
      {message.error && (
        <div style={{ fontSize: 12, color: 'var(--bad)', marginTop: 4 }}>
          ⚠ {message.error}
        </div>
      )}
    </div>
  )
}

/**
 * 자산 도우미: 가구 자산에 대해 Claude에게 묻는 화면. 답은 백엔드가 조회 도구로
 * 실제 데이터를 읽어 만들고, 글자가 생기는 대로 흘려 보여준다. 대화는 이 화면에만
 * 있고(새로고침하면 사라짐) 서버에 저장하지 않는다.
 */
function AssistantPage() {
  const isMobile = useIsMobile()
  const [status, setStatus] = useState<AssistantStatusResponse | null>(null)
  const [statusFailed, setStatusFailed] = useState(false)
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const abortRef = useRef<AbortController | null>(null)
  const bottomRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    apiClient
      .get<AssistantStatusResponse>('/v1/assistant/status')
      .then(({ data }) => setStatus(data ?? null))
      .catch(() => setStatusFailed(true))
    return () => abortRef.current?.abort()
  }, [])

  useEffect(() => {
    bottomRef.current?.scrollIntoView?.({ block: 'end' })
  }, [messages])

  const updateLast = (change: (m: Message) => Message) =>
    setMessages((prev) => {
      const next = [...prev]
      next[next.length - 1] = change(next[next.length - 1])
      return next
    })

  const send = async (text: string) => {
    const question = text.trim()
    if (!question || busy) return
    const asked: Message = { role: 'user', content: question, tools: [] }
    const history = toHistory([...messages, asked])
    setMessages((prev) => [
      ...prev,
      asked,
      { role: 'assistant', content: '', tools: [], pending: true },
    ])
    setInput('')
    setBusy(true)
    const controller = new AbortController()
    abortRef.current = controller
    try {
      await streamAssistantChat(
        history,
        (event) => {
          if (event.type === 'text' && event.text) {
            updateLast((m) => ({ ...m, content: m.content + event.text }))
          } else if (event.type === 'tool') {
            const label = event.label ?? event.tool ?? '데이터'
            updateLast((m) => ({ ...m, tools: [...m.tools, label] }))
          } else if (event.type === 'error') {
            updateLast((m) => ({
              ...m,
              error: event.text ?? '답하지 못했습니다',
            }))
          }
        },
        controller.signal,
      )
    } catch (error) {
      if (error instanceof AssistantNotConfiguredError) {
        setStatus((s) => (s ? { ...s, configured: false } : s))
      }
      if (!controller.signal.aborted) {
        updateLast((m) => ({
          ...m,
          error:
            error instanceof AssistantNotConfiguredError
              ? '도우미가 설정되지 않았습니다'
              : '연결이 끊겨 답을 마치지 못했습니다',
        }))
      }
    } finally {
      updateLast((m) => ({ ...m, pending: false }))
      setBusy(false)
      abortRef.current = null
    }
  }

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // 한글 조합 중 Enter는 글자 확정이라 보내지 않는다.
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      send(input)
    }
  }

  const reset = () => {
    abortRef.current?.abort()
    setMessages([])
  }

  let body
  if (statusFailed) {
    body = (
      <div className="muted" style={{ fontSize: 13 }}>
        도우미 상태를 불러오지 못했습니다.
      </div>
    )
  } else if (!status) {
    body = (
      <div className="muted" style={{ fontSize: 13 }}>
        불러오는 중…
      </div>
    )
  } else if (!status.configured) {
    body = (
      <div data-testid="assistant-not-configured" style={{ fontSize: 13 }}>
        <div style={{ marginBottom: 6 }}>
          자산 도우미가 아직 설정되지 않았습니다.
        </div>
        <div className="muted" style={{ fontSize: 12, lineHeight: 1.6 }}>
          Claude Console에서 API 키를 만들어 배포 서버의{' '}
          <span className="mono">.env</span>에{' '}
          <span className="mono">SJYB_ASSISTANT__API_KEY</span>로 넣고 백엔드를
          다시 배포하세요.
        </div>
      </div>
    )
  } else {
    body = (
      <>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
            minHeight: 200,
          }}
        >
          {messages.length === 0 ? (
            <div>
              <div className="muted" style={{ fontSize: 13, marginBottom: 10 }}>
                순자산, 보유 종목, 브릿지 자금, 배당, 거래내역을 실제 데이터로
                조회해 답합니다.
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {SUGGESTIONS.map((s) => (
                  <Button key={s} size="small" onClick={() => send(s)}>
                    {s}
                  </Button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m, i) => <Bubble key={i} message={m} />)
          )}
          <div ref={bottomRef} />
        </div>
        <div
          style={{
            display: 'flex',
            gap: 8,
            marginTop: 16,
            alignItems: 'flex-end',
          }}
        >
          <Input.TextArea
            aria-label="질문"
            placeholder="자산에 대해 물어보세요 (Enter 보내기, Shift+Enter 줄바꿈)"
            autoSize={{ minRows: 1, maxRows: 6 }}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
            maxLength={8000}
          />
          <Button
            type="primary"
            onClick={() => send(input)}
            loading={busy}
            disabled={!input.trim()}
          >
            보내기
          </Button>
        </div>
        <div className="muted" style={{ fontSize: 11, marginTop: 8 }}>
          {status.model} · 조회한 데이터는 답을 만들기 위해 Anthropic API로
          전송됩니다. 대화는 저장되지 않습니다.
        </div>
      </>
    )
  }

  return (
    <div
      className="card"
      style={{ padding: isMobile ? 16 : 24, maxWidth: 880, margin: '0 auto' }}
      aria-label="자산 도우미"
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          marginBottom: 16,
        }}
      >
        <div>
          <div className="serif" style={{ fontSize: 22 }}>
            자산 도우미
          </div>
          <div className="label-caps" style={{ marginTop: 4 }}>
            ASK · 우리 자산 데이터로 답하는 Claude
          </div>
        </div>
        {messages.length > 0 && (
          <Button size="small" onClick={reset}>
            새 대화
          </Button>
        )}
      </div>
      {body}
    </div>
  )
}

export default AssistantPage
