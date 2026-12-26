import { describe, expect, it } from 'vitest'

import { formatCardValue, readableWon } from './format'

describe('formatCardValue', () => {
  it('금액을 억·만 단위로 읽는다', () => {
    expect(readableWon(123_456_789)).toBe('1억 2,346만 원')
    expect(readableWon(-200_000_000)).toBe('-2억 원')
    // 반올림이 억 단위로 올라가도 '10,000만'이 되지 않는다.
    expect(readableWon(99_999_999)).toBe('1억 원')
  })

  it('비율은 0.05 = 5%로 읽는다', () => {
    expect(formatCardValue('0.0512', 'percent')).toMatch(/^5\.12?%$/)
  })

  it('모르는 값은 0이 아니라 —로 보여준다', () => {
    expect(formatCardValue(null, 'krw')).toBe('—')
    expect(formatCardValue('', 'number')).toBe('—')
    expect(formatCardValue('0', 'number')).toBe('0')
  })

  it('날짜와 글자는 그대로 읽는다', () => {
    expect(formatCardValue('2026-12-26', 'date')).toBe('2026 12 26')
    expect(formatCardValue('약 3배', 'text')).toBe('약 3배')
  })
})
