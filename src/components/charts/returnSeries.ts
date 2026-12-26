export interface ReturnSeries {
  key: string
  name: string
  color: string
  // 날짜별 누적 수익률(%)
  points: { date: string; pct: number }[]
}

export type Row = { date: string } & Record<string, number | string>

/** 시리즈들을 날짜별 한 행으로 합친다(날짜 오름차순). */
export function mergeSeries(series: ReturnSeries[]): Row[] {
  const rows = new Map<string, Row>()
  for (const s of series) {
    for (const p of s.points) {
      const row = rows.get(p.date) ?? { date: p.date }
      row[s.key] = p.pct
      rows.set(p.date, row)
    }
  }
  return [...rows.values()].sort((a, b) => a.date.localeCompare(b.date))
}
