import { describe, expect, it } from 'vitest'

import { summarizeReturn, toReturnPoints } from './returnTrend'

describe('summarizeReturn', () => {
  it('1년 미만이면 구간 수익률만 준다', () => {
    const s = summarizeReturn([
      { date: '2026-06-01', cumulative: 0 },
      { date: '2026-12-01', cumulative: -0.139 },
    ])
    expect(s?.cumulativePct).toBeCloseTo(-13.9, 6)
    expect(s?.annualizedPct).toBeNull()
  })

  it('1년 이상이면 연율도 준다', () => {
    const s = summarizeReturn([
      { date: '2024-01-01', cumulative: 0 },
      { date: '2026-01-01', cumulative: 0.21 },
    ])
    // 2년(731일)에 21% → 연 약 10%
    expect(s?.annualizedPct).toBeCloseTo(9.98, 1)
  })

  it('점이 하나뿐이면 null', () => {
    expect(summarizeReturn([{ date: '2026-01-01', cumulative: 0 }])).toBeNull()
  })
})

describe('toReturnPoints', () => {
  it('누적 수익률을 %로 바꾼다', () => {
    expect(toReturnPoints([{ date: '2026-01-01', cumulative: 0.125 }])).toEqual(
      [{ date: '2026-01-01', pct: 12.5 }],
    )
  })
})
