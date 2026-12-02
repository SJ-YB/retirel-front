// YearAmountTable이 다루는 행과 그 헬퍼. 컴포넌트 파일과 분리해 fast refresh를 지킨다.

export interface YearAmountRow {
  id: number // 화면에서만 쓰는 행 식별자(연도를 바꿔도 유지된다)
  year: number
  amount: number | null
}

let nextRowId = 1

export function newRowId(): number {
  return nextRowId++
}

export function toRows(
  items: { year: number; amount: string | number }[],
): YearAmountRow[] {
  return items.map((i) => ({
    id: newRowId(),
    year: i.year,
    amount: Number(i.amount),
  }))
}

export function hasDuplicateYear(rows: YearAmountRow[]): boolean {
  return new Set(rows.map((r) => r.year)).size !== rows.length
}

export function sumRows(rows: YearAmountRow[]): number {
  return rows.reduce((sum, r) => sum + (r.amount ?? 0), 0)
}
