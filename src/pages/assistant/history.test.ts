import { describe, expect, it } from 'vitest'

import { MAX_HISTORY, toHistory } from './history'
import type { Message } from './history'

const m = (role: Message['role'], content: string, extra = {}): Message => ({
  role,
  content,
  tools: [],
  ...extra,
})

describe('toHistory', () => {
  it('끝난 질문과 답의 글자만 보내고 실패·진행 중인 답은 뺀다', () => {
    expect(
      toHistory([
        m('user', '첫 질문'),
        m('assistant', '', { error: '실패' }),
        m('user', '다시'),
        m('assistant', '답', { tools: ['브릿지'] }),
        m('user', '새 질문'),
        m('assistant', '', { pending: true }),
      ]),
    ).toEqual([
      { role: 'user', content: '첫 질문' },
      { role: 'user', content: '다시' },
      { role: 'assistant', content: '답' },
      { role: 'user', content: '새 질문' },
    ])
  })

  it('최근 것만 남기고 질문으로 시작하게 자른다', () => {
    const long: Message[] = []
    for (let i = 0; i < 30; i++)
      long.push(m('user', `q${i}`), m('assistant', `a${i}`))
    long.push(m('user', 'last'))
    const turns = toHistory(long)
    expect(turns.length).toBeLessThanOrEqual(MAX_HISTORY)
    expect(turns[0].role).toBe('user')
    expect(turns[turns.length - 1]).toEqual({ role: 'user', content: 'last' })
  })
})
