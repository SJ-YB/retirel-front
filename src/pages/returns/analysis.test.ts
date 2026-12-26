import { describe, expect, it } from 'vitest'

import { maxDrawdown, rebaseFrom, yearlyReturns } from './analysis'

const pt = (date: string, cumulative: number) => ({ date, cumulative })

describe('rebaseFrom', () => {
  it('시작일 이후만 남기고 첫날을 0으로 맞춘다', () => {
    const out = rebaseFrom(
      [pt('2025-01-01', 0), pt('2025-06-01', 0.1), pt('2025-12-31', 0.21)],
      '2025-06-01',
    )
    expect(out.map((p) => p.date)).toEqual(['2025-06-01', '2025-12-31'])
    expect(out[0].cumulative).toBe(0)
    expect(out[1].cumulative).toBeCloseTo(0.1, 10)
  })

  it('시작일이 없으면 그대로', () => {
    const pts = [pt('2025-01-01', 0.05)]
    expect(rebaseFrom(pts, null)[0].cumulative).toBe(0)
  })
})

describe('yearlyReturns', () => {
  it('전년 말 대비 그해 말, 첫해와 올해는 일부 기간으로 표시한다', () => {
    const years = yearlyReturns([
      pt('2024-10-15', 0),
      pt('2024-12-31', 0.1),
      pt('2025-06-30', 0.0),
      pt('2025-12-31', 0.32),
      pt('2026-12-26', 0.188),
    ])
    expect(years.map((y) => [y.year, y.partial])).toEqual([
      [2024, true],
      [2025, false],
      [2026, true],
    ])
    expect(years[0].value).toBeCloseTo(0.1, 10)
    expect(years[1].value).toBeCloseTo(1.32 / 1.1 - 1, 10)
    expect(years[2].value).toBeCloseTo(1.188 / 1.32 - 1, 10)
    expect(years[1].from).toBe('2024-12-31')
  })

  it('점이 부족하면 빈 목록', () => {
    expect(yearlyReturns([pt('2025-01-01', 0)])).toEqual([])
  })
})

describe('maxDrawdown', () => {
  it('앞선 최고점 대비 가장 깊은 하락과 회복일을 찾는다', () => {
    const dd = maxDrawdown([
      pt('2025-01-01', 0),
      pt('2025-02-01', 0.5),
      pt('2025-03-01', 0.2),
      pt('2025-04-01', -0.1), // 1.5 → 0.9 = -40%
      pt('2025-05-01', 0.6),
    ])
    expect(dd?.value).toBeCloseTo(-0.4, 10)
    expect(dd?.peak).toBe('2025-02-01')
    expect(dd?.trough).toBe('2025-04-01')
    expect(dd?.recovered).toBe('2025-05-01')
  })

  it('아직 회복하지 못했으면 recovered가 null, 하락이 없으면 null', () => {
    expect(
      maxDrawdown([
        pt('2025-01-01', 0),
        pt('2025-02-01', 0.2),
        pt('2025-03-01', 0.1),
      ])?.recovered,
    ).toBeNull()
    expect(maxDrawdown([pt('2025-01-01', 0), pt('2025-02-01', 0.2)])).toBeNull()
  })
})
