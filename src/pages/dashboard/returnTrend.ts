import type { ReturnPointResponse } from '../../types/networth'
import type { ReturnChartPoint } from '../../components/charts/ReturnChart'

const DAYS_PER_YEAR = 365.25

export function toReturnPoints(
  points: ReturnPointResponse[],
): ReturnChartPoint[] {
  return points.map((p) => ({ date: p.date, pct: p.cumulative * 100 }))
}

/**
 * 구간 누적 수익률(%)과, 구간이 1년 이상이면 연율(%). 점이 2개 미만이면 null.
 */
export function summarizeReturn(
  points: ReturnPointResponse[],
): { cumulativePct: number; annualizedPct: number | null } | null {
  if (points.length < 2) return null
  const first = points[0]
  const last = points[points.length - 1]
  const growth = (1 + last.cumulative) / (1 + first.cumulative)
  const days =
    (Date.parse(last.date) - Date.parse(first.date)) / (24 * 60 * 60 * 1000)
  const annualizedPct =
    days >= 365 ? (growth ** (DAYS_PER_YEAR / days) - 1) * 100 : null
  return { cumulativePct: (growth - 1) * 100, annualizedPct }
}
