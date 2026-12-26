import type { ReturnPointResponse } from '../../types/networth'

/** 구간의 첫날을 0으로 맞춰 자른다(start 이후만). */
export function rebaseFrom(
  points: ReturnPointResponse[],
  start: string | null,
): ReturnPointResponse[] {
  const window = start ? points.filter((p) => p.date >= start) : points
  if (window.length === 0) return []
  const base = 1 + window[0].cumulative
  return window.map((p) => ({
    date: p.date,
    cumulative: (1 + p.cumulative) / base - 1,
  }))
}

export interface YearReturn {
  year: number
  // 그 해 수익률(0.1 = +10%)
  value: number
  // 한 해를 다 채우지 못했다(첫해·올해)
  partial: boolean
  from: string
  to: string
}

/**
 * 달력 연도별 수익률. 전년 마지막 날 대비 그해 마지막 날(올해는 마지막 점)이다.
 * 첫해는 첫 보유일부터 계산한다.
 */
export function yearlyReturns(points: ReturnPointResponse[]): YearReturn[] {
  if (points.length < 2) return []
  const result: YearReturn[] = []
  let prev = points[0]
  let i = 0
  while (i < points.length) {
    const year = Number(points[i].date.slice(0, 4))
    let last = points[i]
    while (i < points.length && Number(points[i].date.slice(0, 4)) === year) {
      last = points[i]
      i += 1
    }
    if (last.date > prev.date) {
      // 첫해는 1월 1일에 시작하지 않으면, 어느 해든 12월 31일까지 없으면 일부만 있다.
      const startsMidYear = prev === points[0] && !prev.date.endsWith('-01-01')
      result.push({
        year,
        value: (1 + last.cumulative) / (1 + prev.cumulative) - 1,
        partial: startsMidYear || !last.date.endsWith('-12-31'),
        from: prev.date,
        to: last.date,
      })
    }
    prev = last
  }
  return result
}

export interface Drawdown {
  // 고점 대비 가장 크게 떨어진 폭(-0.3 = -30%)
  value: number
  peak: string
  trough: string
  // 그 고점을 다시 넘은 날. 아직이면 null
  recovered: string | null
}

/** 최대 낙폭: 앞선 최고점 대비 가장 깊이 떨어진 때. 하락이 없으면 null. */
export function maxDrawdown(points: ReturnPointResponse[]): Drawdown | null {
  let peakValue = -Infinity
  let peakDate = ''
  let worst: Drawdown | null = null
  for (const p of points) {
    const wealth = 1 + p.cumulative
    if (wealth > peakValue) {
      peakValue = wealth
      peakDate = p.date
    }
    const dd = wealth / peakValue - 1
    if (dd < 0 && (worst == null || dd < worst.value)) {
      worst = { value: dd, peak: peakDate, trough: p.date, recovered: null }
    }
  }
  if (!worst) return null
  const peakWealth =
    1 + (points.find((p) => p.date === worst.peak)?.cumulative ?? 0)
  const back = points.find(
    (p) => p.date > worst.trough && 1 + p.cumulative >= peakWealth,
  )
  return { ...worst, recovered: back?.date ?? null }
}
