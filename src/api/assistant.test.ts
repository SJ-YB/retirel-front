import { describe, expect, it, vi } from 'vitest'

import { splitEvents } from './assistant'

vi.mock('../config/env.ts', () => ({ ENV: { API_BASE_URL: 'http://api' } }))
vi.mock('../stores/authStore.ts', () => ({
  useAuthStore: { getState: () => ({ token: null, clearAuth: vi.fn() }) },
}))

describe('splitEvents', () => {
  it('완성된 이벤트만 꺼내고 남은 조각은 돌려준다', () => {
    const { events, rest } = splitEvents(
      'data: {"type":"tool","label":"브릿지"}\n\ndata: {"type":"text","text":"9억"}\n\ndata: {"type":"te',
    )
    expect(events).toEqual([
      { type: 'tool', label: '브릿지' },
      { type: 'text', text: '9억' },
    ])
    expect(rest).toBe('data: {"type":"te')
  })

  it('빈 본문은 이벤트가 없다', () => {
    expect(splitEvents('')).toEqual({ events: [], rest: '' })
  })
})
