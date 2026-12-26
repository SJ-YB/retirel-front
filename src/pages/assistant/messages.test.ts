import { describe, expect, it } from 'vitest'

import type {
  A2uiMessage,
  ConversationDetailResponse,
} from '../../types/assistant'
import {
  applyEvent,
  formatTime,
  fromDetail,
  pendingAnswer,
  UNFINISHED,
} from './messages'

const ui = { version: '1.0' } as unknown as A2uiMessage

describe('applyEvent', () => {
  it('글과 카드를 나온 순서대로 쌓고 이어지는 글은 합친다', () => {
    const answer = [
      { type: 'tool' as const, label: '브릿지' },
      { type: 'tool' as const, label: '브릿지' },
      { type: 'text' as const, text: '9' },
      { type: 'text' as const, text: '억' },
      { type: 'ui' as const, ui },
      { type: 'text' as const, text: '끝' },
      { type: 'done' as const },
    ].reduce(applyEvent, pendingAnswer())
    expect(answer.tools).toEqual(['브릿지'])
    expect(answer.blocks).toEqual([
      { type: 'text', text: '9억' },
      { type: 'ui', ui },
      { type: 'text', text: '끝' },
    ])
  })
})

describe('fromDetail', () => {
  const detail = (answering: boolean): ConversationDetailResponse => ({
    conversation: {
      id: 'c1',
      title: 't',
      author: 'a@x.com',
      mine: false,
      created_at: '2026-12-26T09:00:00',
      updated_at: '2026-12-26T09:00:00',
      messages: 1,
    },
    messages: [
      {
        role: 'user',
        author: 'a@x.com',
        mine: false,
        content: 'q',
        blocks: [],
        tools: [],
        error: null,
        created_at: '2026-12-26T09:00:00',
      },
    ],
    answering,
  })

  it('답하는 중인 질문에는 기다리는 답을 붙인다', () => {
    expect(fromDetail(detail(true))[1].pending).toBe(true)
  })

  it('답 없이 끝난 질문은 다시 물어보라고 안내한다', () => {
    expect(fromDetail(detail(false))[1].error).toBe(UNFINISHED)
  })
})

it('시각을 화면 형식으로 바꾼다', () => {
  expect(formatTime('2026-12-26T09:05:33.120000')).toBe('2026 12 26 09:05')
})
