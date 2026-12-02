import { describe, expect, it } from 'vitest'

import { formatTimeUntil, timeUntil } from './bridge'

describe('timeUntil', () => {
  it('남은 년·개월을 센다', () => {
    expect(timeUntil('2045-06-15', '2026-12-02')).toEqual({
      years: 18,
      months: 6,
    })
  })

  it('일이 모자라면 한 달을 덜 센다', () => {
    expect(timeUntil('2027-01-01', '2026-12-02')).toEqual({
      years: 0,
      months: 0,
    })
  })

  it('이미 지났거나 오늘이면 null', () => {
    expect(timeUntil('2026-12-02', '2026-12-02')).toBeNull()
    expect(timeUntil('2020-01-01', '2026-12-02')).toBeNull()
  })
})

describe('formatTimeUntil', () => {
  it('표기', () => {
    expect(formatTimeUntil({ years: 18, months: 6 })).toBe('18년 6개월')
    expect(formatTimeUntil({ years: 2, months: 0 })).toBe('2년')
    expect(formatTimeUntil({ years: 0, months: 0 })).toBe('1개월 이내')
    expect(formatTimeUntil(null)).toBe('이미 수령 가능')
  })
})
