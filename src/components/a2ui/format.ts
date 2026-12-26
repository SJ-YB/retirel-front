import { fmt } from '../../utils/format'

// 백엔드 cards.py의 Format과 같다.
export type CardFormat = 'krw' | 'usd' | 'percent' | 'number' | 'date' | 'text'

/** 큰 금액을 '1억 2,345만 원'처럼 읽는다. 1만 원보다 작으면 원 단위 그대로. */
export function readableWon(n: number): string {
  const sign = n < 0 ? '-' : ''
  const man = Math.round(Math.abs(n) / 10_000)
  if (man === 0) return fmt.won(n)
  const eok = Math.floor(man / 10_000)
  const rest = man % 10_000
  const parts = []
  if (eok > 0) parts.push(`${eok.toLocaleString('en-US')}억`)
  if (rest > 0) parts.push(`${rest.toLocaleString('en-US')}만`)
  return `${sign}${parts.join(' ')} 원`
}

/** 차트 축처럼 좁은 자리의 금액. */
export function shortWon(n: number): string {
  const abs = Math.abs(n)
  if (abs >= 1e8) return `${Number((n / 1e8).toFixed(2))}억`
  if (abs >= 1e4) return `${Math.round(n / 1e4).toLocaleString('en-US')}만`
  return `${Math.round(n)}`
}

/** 카드의 값을 글자로 바꾼다. 모르는 값은 '—'다. */
export function formatCardValue(value: unknown, format: CardFormat): string {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'boolean') return value ? '예' : '아니요'
  if (format === 'text') return String(value)
  if (format === 'date') return fmt.dateYmd(String(value).slice(0, 10))
  const n = Number(value)
  if (!Number.isFinite(n)) return String(value)
  if (format === 'krw') return readableWon(n)
  if (format === 'usd') return fmt.usd2(n)
  if (format === 'percent') return fmt.pct(n * 100, false)
  return n.toLocaleString('en-US', { maximumFractionDigits: 2 })
}
