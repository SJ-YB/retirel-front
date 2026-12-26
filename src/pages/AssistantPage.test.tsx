import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import AssistantPage from './AssistantPage'
import { apiClient } from '../api'
import {
  AssistantNotConfiguredError,
  ConversationBusyError,
  streamAssistantChat,
} from '../api/assistant'
import type {
  AssistantEvent,
  ConversationDetailResponse,
  ConversationResponse,
} from '../types/assistant'

vi.mock('../api', () => ({ apiClient: { get: vi.fn(), delete: vi.fn() } }))
vi.mock('../api/assistant', () => ({
  AssistantNotConfiguredError: class extends Error {},
  ConversationBusyError: class extends Error {},
  ConversationMissingError: class extends Error {},
  streamAssistantChat: vi.fn(),
}))

const mockedGet = vi.mocked(apiClient.get)
const mockedStream = vi.mocked(streamAssistantChat)

const conversation = (
  id: string,
  extra: Partial<ConversationResponse> = {},
): ConversationResponse => ({
  id,
  title: `대화 ${id}`,
  author: 'me@x.com',
  mine: true,
  created_at: '2026-12-26T09:00:00',
  updated_at: '2026-12-26T09:05:00',
  messages: 2,
  ...extra,
})

const detail = (
  answering: boolean,
  answerText?: string,
): ConversationDetailResponse => {
  const base = { tools: [], error: null, created_at: '2026-12-26T09:00:00' }
  return {
    conversation: conversation('c1', { author: 'spouse@x.com', mine: false }),
    messages: [
      {
        ...base,
        role: 'user',
        author: 'spouse@x.com',
        mine: false,
        content: '배우자 질문',
        blocks: [],
      },
      ...(answerText
        ? [
            {
              ...base,
              role: 'assistant' as const,
              author: null,
              mine: false,
              content: answerText,
              blocks: [{ type: 'text' as const, text: answerText }],
            },
          ]
        : []),
    ],
    answering,
  }
}

function configured(
  value: boolean,
  replies: Record<string, () => unknown> = {},
) {
  mockedGet.mockImplementation(async (url) => {
    const reply = replies[url.replace('/v1/assistant/', '')]
    if (reply) return { data: reply() }
    return { data: { configured: value, model: 'claude-opus-5-5' } }
  })
}

function renderAt(path = '/assistant') {
  const router = createMemoryRouter(
    [{ path: '/assistant/:conversationId?', element: <AssistantPage /> }],
    { initialEntries: [path] },
  )
  render(<RouterProvider router={router} />)
  return router
}

function answer(events: AssistantEvent[]) {
  mockedStream.mockImplementation(async (_question, onEvent) => {
    events.forEach(onEvent)
  })
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('AssistantPage', () => {
  it('설정이 안 됐으면 키 설정 방법을 안내한다', async () => {
    configured(false)
    renderAt()
    expect(
      await screen.findByTestId('assistant-not-configured'),
    ).toHaveTextContent('SJYB_ASSISTANT__OAUTH_TOKEN')
  })

  it('질문을 보내면 조회한 데이터와 답을 흘려 보여준다', async () => {
    configured(true)
    answer([
      { type: 'tool', tool: 'get_bridge', label: '브릿지 가용 자금' },
      { type: 'text', text: '브릿지 자금은 ' },
      { type: 'text', text: '**9억 원**입니다.' },
      { type: 'done', stop_reason: 'end_turn' },
    ])
    renderAt()

    await userEvent.type(
      await screen.findByLabelText('질문'),
      '브릿지 얼마?{Enter}',
    )

    expect(await screen.findByText('9억 원')).toBeInTheDocument()
    expect(screen.getByTestId('assistant-tools')).toHaveTextContent(
      '조회 · 브릿지 가용 자금',
    )
    expect(screen.getByTestId('assistant-message-user')).toHaveTextContent(
      '브릿지 얼마?',
    )
    expect(mockedStream.mock.calls[0][0]).toEqual({
      question: '브릿지 얼마?',
      conversation_id: undefined,
    })
  })

  it('새 대화는 주소가 생기고 다음 질문은 그 대화에 이어진다', async () => {
    configured(true)
    answer([
      { type: 'conversation', conversation_id: 'new1', title: '제목' },
      { type: 'text', text: '1억' },
      { type: 'done' },
    ])
    const router = renderAt()

    await userEvent.click(
      await screen.findByText('지금 순자산과 구성을 요약해줘'),
    )
    await screen.findByText('1억')
    expect(router.state.location.pathname).toBe('/assistant/new1')
    // 방금 만든 대화를 다시 읽지 않는다.
    expect(mockedGet).toHaveBeenCalledTimes(1)

    await userEvent.type(screen.getByLabelText('질문'), '더 자세히{Enter}')
    await waitFor(() => expect(mockedStream).toHaveBeenCalledTimes(2))
    expect(mockedStream.mock.calls[1][0]).toEqual({
      question: '더 자세히',
      conversation_id: 'new1',
    })

    await userEvent.click(await screen.findByText('새 대화'))
    expect(router.state.location.pathname).toBe('/assistant')
    expect(screen.queryByText('1억')).not.toBeInTheDocument()
  })

  it('링크로 연 대화에 누가 물었는지 보여준다', async () => {
    configured(true, { 'conversations/c1': () => detail(false, '기록된 답') })
    renderAt('/assistant/c1')
    expect(await screen.findByText('기록된 답')).toBeInTheDocument()
    expect(screen.getByText('spouse')).toBeInTheDocument()
  })

  it('답을 만드는 중인 대화는 끝날 때까지 다시 읽는다', async () => {
    let reads = 0
    configured(true, {
      'conversations/c1': () =>
        ++reads === 1 ? detail(true) : detail(false, '늦은 답'),
    })
    renderAt('/assistant/c1')
    expect(await screen.findByText('생각 중…')).toBeInTheDocument()
    expect(
      await screen.findByText('늦은 답', {}, { timeout: 4500 }),
    ).toBeInTheDocument()
  }, 8000)

  it('답을 받다 연결이 끊기면 기록에서 이어 본다', async () => {
    configured(true, { 'conversations/c1': () => detail(false, '마저 쓴 답') })
    answer([
      { type: 'conversation', conversation_id: 'c1', title: 't' },
      { type: 'text', text: '앞부분' },
    ])
    renderAt()
    await userEvent.type(await screen.findByLabelText('질문'), 'q{Enter}')
    expect(await screen.findByText('마저 쓴 답')).toBeInTheDocument()
  })

  it('다른 구성원이 묻는 중이면 알리고 쓴 질문을 돌려준다', async () => {
    configured(true, { 'conversations/c1': () => detail(false, 'a') })
    mockedStream.mockRejectedValue(new ConversationBusyError())
    renderAt('/assistant/c1')
    await screen.findByText('a')
    await userEvent.type(screen.getByLabelText('질문'), '이어서{Enter}')
    expect(await screen.findByText(/아직 답하는 중/)).toBeInTheDocument()
    expect(screen.getByLabelText('질문')).toHaveValue('이어서')
  })

  it('기록에서 찾고, 내가 시작한 대화만 지울 수 있다', async () => {
    configured(true, {
      conversations: () => [
        conversation('c1'),
        conversation('c2', { mine: false, author: 'spouse@x.com' }),
      ],
      'conversations/c2': () => detail(false, '기록된 답'),
    })
    vi.mocked(apiClient.delete).mockResolvedValue({})
    const router = renderAt()
    await userEvent.click(
      await screen.findByRole('button', { name: /기\s*록/ }),
    )

    await screen.findByText('대화 c2')
    expect(screen.queryByLabelText('대화 c2 지우기')).not.toBeInTheDocument()
    await userEvent.click(screen.getByLabelText('대화 c1 지우기'))
    const confirm = await screen.findByText('이 대화를 지울까요?')
    expect(confirm).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '지우기' }))
    await waitFor(() =>
      expect(screen.queryByText('대화 c1')).not.toBeInTheDocument(),
    )
    expect(apiClient.delete).toHaveBeenCalledWith(
      '/v1/assistant/conversations/c1',
    )

    await userEvent.type(screen.getByLabelText('기록 검색'), '연금')
    await waitFor(() =>
      expect(mockedGet).toHaveBeenCalledWith('/v1/assistant/conversations', {
        params: { query: '연금', limit: 30, offset: 0 },
      }),
    )
    await userEvent.click(screen.getByText('대화 c2'))
    expect(router.state.location.pathname).toBe('/assistant/c2')
  })

  it('오류 이벤트를 답 아래에 알린다', async () => {
    configured(true)
    answer([{ type: 'error', text: 'Claude API 오류로 답하지 못했습니다.' }])
    renderAt()
    await userEvent.type(await screen.findByLabelText('질문'), 'q{Enter}')
    expect(
      await screen.findByText(/Claude API 오류로 답하지 못했습니다/),
    ).toBeInTheDocument()
  })

  it('서버가 설정 안 됨(503)이라 하면 안내 화면으로 바꾼다', async () => {
    configured(true)
    mockedStream.mockRejectedValue(new AssistantNotConfiguredError())
    renderAt()
    await userEvent.type(await screen.findByLabelText('질문'), 'q{Enter}')
    expect(
      await screen.findByTestId('assistant-not-configured'),
    ).toBeInTheDocument()
  })
})
