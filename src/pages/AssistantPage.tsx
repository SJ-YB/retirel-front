import { useCallback, useEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { Button, Input } from 'antd'
import { useNavigate, useParams } from 'react-router-dom'

import { apiClient } from '../api'
import {
  AssistantNotConfiguredError,
  ConversationBusyError,
  ConversationMissingError,
  streamAssistantChat,
} from '../api/assistant'
import { useIsMobile } from '../hooks/useIsMobile'
import type {
  AssistantStatusResponse,
  ConversationDetailResponse,
} from '../types/assistant'
import Bubble from './assistant/Bubble'
import HistoryDrawer from './assistant/HistoryDrawer'
import {
  applyEvent,
  fromDetail,
  pendingAnswer,
  question as asQuestion,
} from './assistant/messages'
import type { Message } from './assistant/messages'

const SUGGESTIONS = [
  '지금 순자산과 구성을 요약해줘',
  '언제 은퇴할 수 있을지 시점별로 보여줘',
  '55세 전에 쓸 수 있는 브릿지 자금은 얼마야?',
  '우리 계좌 기준으로 은퇴 전에 챙길 절세·연금 제도를 알려줘',
  '홈 화면의 브릿지 자금은 어떻게 계산한 값이야?',
  '보유 종목 중 비중이 큰 상위 5개를 알려줘',
]
// 다른 곳에서 만들고 있는 답을 기다리며 다시 읽는 간격
const POLL_MS = 3000

function askError(error: unknown): string {
  if (error instanceof AssistantNotConfiguredError)
    return '도우미가 설정되지 않았습니다'
  if (error instanceof ConversationBusyError)
    return '앞 질문에 아직 답하는 중입니다. 답이 끝나면 다시 물어봐 주세요.'
  if (error instanceof ConversationMissingError)
    return '지워진 대화입니다. 새 대화에서 물어봐 주세요.'
  return '연결이 끊겨 답을 마치지 못했습니다'
}

/**
 * 자산 도우미: 가구 자산에 대해 Claude에게 묻는 화면. 답은 백엔드가 조회 도구로
 * 실제 데이터를 읽어 만들고, 글자와 카드가 생기는 대로 흘려 보여준다. 대화는
 * 서버에 기록되어 가구 구성원 모두가 찾아보고 이어서 물을 수 있다. 주소의
 * conversationId가 지금 보는 대화이고, 없으면 새 대화다.
 */
function AssistantPage() {
  const isMobile = useIsMobile()
  const navigate = useNavigate()
  const { conversationId } = useParams()
  const [status, setStatus] = useState<AssistantStatusResponse | null>(null)
  const [statusFailed, setStatusFailed] = useState(false)
  const [messages, setMessages] = useState<Message[]>([])
  const [title, setTitle] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const abortRef = useRef<AbortController | null>(null)
  // 화면에 떠 있는 대화. 방금 만든 대화의 주소로 옮길 때 다시 읽지 않게 한다.
  const shownRef = useRef<string | undefined>(undefined)
  const pollRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const bottomRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    apiClient
      .get<AssistantStatusResponse>('/v1/assistant/status')
      .then(({ data }) => setStatus(data ?? null))
      .catch(() => setStatusFailed(true))
  }, [])

  /** 기록된 대화를 읽는다. 답을 만드는 중이면 끝날 때까지 다시 읽는다. */
  const load = useCallback(async (id: string) => {
    clearTimeout(pollRef.current)
    try {
      const { data } = await apiClient.get<ConversationDetailResponse>(
        `/v1/assistant/conversations/${id}`,
      )
      if (shownRef.current !== id) return
      setMessages(fromDetail(data))
      setTitle(data.conversation.title)
      setLoadError(null)
      setBusy(data.answering)
      if (data.answering) pollRef.current = setTimeout(() => load(id), POLL_MS)
    } catch {
      if (shownRef.current !== id) return
      setBusy(false)
      setLoadError('대화를 불러오지 못했습니다. 지워진 대화일 수 있습니다.')
    }
  }, [])

  useEffect(() => {
    if (shownRef.current === conversationId) return
    // 보던 답은 서버가 마저 만들어 기록하므로 받기만 멈춘다.
    abortRef.current?.abort()
    clearTimeout(pollRef.current)
    shownRef.current = conversationId
    setMessages([])
    setTitle(null)
    setLoadError(null)
    setCopied(false)
    setBusy(Boolean(conversationId))
    if (conversationId) load(conversationId)
  }, [conversationId, load])

  useEffect(
    () => () => {
      abortRef.current?.abort()
      clearTimeout(pollRef.current)
      shownRef.current = undefined
    },
    [],
  )

  useEffect(() => {
    bottomRef.current?.scrollIntoView?.({ block: 'end' })
  }, [messages])

  const send = async (text: string) => {
    const question = text.trim()
    if (!question || busy) return
    const controller = new AbortController()
    abortRef.current = controller
    const updateLast = (change: (m: Message) => Message) => {
      // 다른 대화로 옮긴 뒤 도착한 조각은 버린다.
      if (controller.signal.aborted) return
      setMessages((prev) => [
        ...prev.slice(0, -1),
        change(prev[prev.length - 1]),
      ])
    }
    let recorded = false
    let finished = false
    setMessages((prev) => [...prev, asQuestion(question), pendingAnswer()])
    setInput('')
    setBusy(true)
    try {
      await streamAssistantChat(
        { question, conversation_id: shownRef.current },
        (event) => {
          if (controller.signal.aborted) return
          if (event.type === 'conversation' && event.conversation_id) {
            recorded = true
            setTitle(event.title ?? null)
            if (shownRef.current !== event.conversation_id) {
              shownRef.current = event.conversation_id
              navigate(`/assistant/${event.conversation_id}`, { replace: true })
            }
            return
          }
          if (event.type === 'done' || event.type === 'error') finished = true
          updateLast((m) => applyEvent(m, event))
        },
        controller.signal,
      )
      if (!finished) throw new Error('답이 끝나기 전에 연결이 끊겼습니다')
    } catch (error) {
      if (controller.signal.aborted) return
      if (error instanceof AssistantNotConfiguredError) {
        setStatus((s) => (s ? { ...s, configured: false } : s))
      }
      if (recorded && shownRef.current) {
        // 연결만 끊겼을 뿐 서버는 답을 마저 만든다. 기록에서 이어 본다.
        load(shownRef.current)
        return
      }
      updateLast((m) => ({ ...m, error: askError(error) }))
      setInput(question)
    }
    if (controller.signal.aborted) return
    updateLast((m) => ({ ...m, pending: false }))
    setBusy(false)
    abortRef.current = null
  }

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // 한글 조합 중 Enter는 글자 확정이라 보내지 않는다.
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      send(input)
    }
  }

  const startNew = () => {
    if (conversationId) {
      navigate('/assistant')
      return
    }
    abortRef.current?.abort()
    setMessages([])
    setBusy(false)
  }

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopied(true)
    } catch {
      setCopied(false)
    }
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
          내 컴퓨터에서 <span className="mono">claude setup-token</span>으로
          만든 토큰을 배포 서버의 <span className="mono">.env</span>에{' '}
          <span className="mono">SJYB_ASSISTANT__OAUTH_TOKEN</span>로 넣고
          백엔드를 다시 배포하세요.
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
          {loadError ? (
            <div role="alert" className="muted" style={{ fontSize: 13 }}>
              {loadError}
            </div>
          ) : conversationId && messages.length === 0 ? (
            <div className="muted" style={{ fontSize: 13 }}>
              대화를 불러오는 중…
            </div>
          ) : messages.length === 0 ? (
            <div>
              <div className="muted" style={{ fontSize: 13, marginBottom: 10 }}>
                앱에 보이는 값의 뜻, 은퇴 시점, 절세·연금 제도를 우리 자산
                데이터로 조회해 답합니다.
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {SUGGESTIONS.map((s) => (
                  <Button
                    key={s}
                    size="small"
                    style={{
                      height: 'auto',
                      maxWidth: '100%',
                      textAlign: 'left',
                      whiteSpace: 'normal',
                    }}
                    onClick={() => send(s)}
                  >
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
            disabled={!input.trim() || Boolean(loadError)}
          >
            보내기
          </Button>
        </div>
        <div className="muted" style={{ fontSize: 11, marginTop: 8 }}>
          {status.model} · 조회한 데이터는 답을 만들기 위해 Anthropic으로
          전송됩니다. 대화는 앱 서버에 저장되며, 로그인한 가구 구성원 모두가
          보고 이어서 물을 수 있습니다.
        </div>
      </>
    )
  }

  return (
    <div
      className="card"
      // width가 없으면 넓은 카드나 표에 맞춰 화면보다 넓어진다.
      style={{
        padding: isMobile ? 16 : 24,
        width: '100%',
        maxWidth: 880,
        margin: '0 auto',
      }}
      aria-label="자산 도우미"
    >
      <div
        style={{
          display: 'flex',
          flexWrap: isMobile ? 'wrap' : 'nowrap',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: 12,
          marginBottom: 16,
        }}
      >
        <div style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
          <div className="serif" style={{ fontSize: 22 }}>
            자산 도우미
          </div>
          <div className="label-caps" style={{ marginTop: 4 }}>
            {title ?? 'ASK · 우리 자산 데이터로 답하는 Claude'}
          </div>
        </div>
        {status?.configured && (
          <div style={{ display: 'flex', flex: 'none', gap: 6 }}>
            {conversationId && !loadError && (
              <Button size="small" onClick={copyLink}>
                {copied ? '복사됨' : '링크 복사'}
              </Button>
            )}
            <Button size="small" onClick={() => setHistoryOpen(true)}>
              기록
            </Button>
            {(messages.length > 0 || conversationId) && (
              <Button size="small" onClick={startNew}>
                새 대화
              </Button>
            )}
          </div>
        )}
      </div>
      {body}
      <HistoryDrawer
        open={historyOpen}
        currentId={conversationId}
        onClose={() => setHistoryOpen(false)}
        onRemoved={(id) => {
          if (id === shownRef.current) navigate('/assistant')
        }}
      />
    </div>
  )
}

export default AssistantPage
