import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import AssistantPage from './AssistantPage'
import { apiClient } from '../api'
import {
  AssistantNotConfiguredError,
  streamAssistantChat,
} from '../api/assistant'
import type { AssistantEvent, AssistantTurn } from '../types/assistant'

vi.mock('../api', () => ({ apiClient: { get: vi.fn() } }))
vi.mock('../api/assistant', () => ({
  AssistantNotConfiguredError: class extends Error {},
  streamAssistantChat: vi.fn(),
}))

const mockedGet = vi.mocked(apiClient.get)
const mockedStream = vi.mocked(streamAssistantChat)

function configured(value: boolean) {
  mockedGet.mockResolvedValue({
    data: { configured: value, model: 'claude-opus-5-5' },
  })
}

function answer(events: AssistantEvent[]) {
  mockedStream.mockImplementation(async (_history, onEvent) => {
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
    render(<AssistantPage />)
    expect(
      await screen.findByTestId('assistant-not-configured'),
    ).toHaveTextContent('SJYB_ASSISTANT__API_KEY')
  })

  it('질문을 보내면 조회한 데이터와 답을 흘려 보여준다', async () => {
    configured(true)
    answer([
      { type: 'tool', tool: 'get_bridge', label: '브릿지 가용 자금' },
      { type: 'text', text: '브릿지 자금은 ' },
      { type: 'text', text: '**9억 원**입니다.' },
      { type: 'done', stop_reason: 'end_turn' },
    ])
    render(<AssistantPage />)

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
    expect(mockedStream.mock.calls[0][0]).toEqual([
      { role: 'user', content: '브릿지 얼마?' },
    ])
  })

  it('다음 질문에는 앞 대화의 글자를 함께 보낸다', async () => {
    configured(true)
    answer([{ type: 'text', text: '1억' }])
    render(<AssistantPage />)

    await userEvent.click(
      await screen.findByText('지금 순자산과 구성을 요약해줘'),
    )
    await screen.findByText('1억')
    await userEvent.type(screen.getByLabelText('질문'), '더 자세히{Enter}')

    await waitFor(() => expect(mockedStream).toHaveBeenCalledTimes(2))
    const history = mockedStream.mock.calls[1][0] as AssistantTurn[]
    expect(history).toEqual([
      { role: 'user', content: '지금 순자산과 구성을 요약해줘' },
      { role: 'assistant', content: '1억' },
      { role: 'user', content: '더 자세히' },
    ])
  })

  it('오류 이벤트를 답 아래에 알린다', async () => {
    configured(true)
    answer([{ type: 'error', text: 'Claude API 오류로 답하지 못했습니다.' }])
    render(<AssistantPage />)
    await userEvent.type(await screen.findByLabelText('질문'), 'q{Enter}')
    expect(
      await screen.findByText(/Claude API 오류로 답하지 못했습니다/),
    ).toBeInTheDocument()
  })

  it('서버가 설정 안 됨(503)이라 하면 안내 화면으로 바꾼다', async () => {
    configured(true)
    mockedStream.mockRejectedValue(new AssistantNotConfiguredError())
    render(<AssistantPage />)
    await userEvent.type(await screen.findByLabelText('질문'), 'q{Enter}')
    expect(
      await screen.findByTestId('assistant-not-configured'),
    ).toBeInTheDocument()
  })
})
