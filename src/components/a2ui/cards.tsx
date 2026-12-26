import type { ReactNode } from 'react'

import AllocationDonut from '../charts/AllocationDonut'
import { formatCardValue, readableWon, shortWon } from './format'
import type { CardFormat } from './format'
import { REST_COLOR, SERIES_COLORS } from './palette'
import TrendLines from './TrendLines'
import type { TrendSeries } from './TrendLines'

// 값의 모양은 백엔드 src/assistant/application/cards.py가 정한다.

function CardFrame({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <section className="ask-card" aria-label={title}>
      <div className="label-caps" style={{ marginBottom: 10 }}>
        {title}
      </div>
      {children}
    </section>
  )
}

const NUMERIC: ReadonlySet<CardFormat> = new Set([
  'krw',
  'usd',
  'percent',
  'number',
])

export interface MetricItem {
  label: string
  value: unknown
  format: CardFormat
  computed: boolean
  note: string | null
}

export function MetricsView({
  title,
  items,
}: {
  title: string
  items: MetricItem[]
}) {
  return (
    <CardFrame title={title}>
      <div className="ask-metrics">
        {items.map((item, i) => (
          <div key={i}>
            <div className="muted" style={{ fontSize: 12 }}>
              {item.label}
            </div>
            <div className="serif num" style={{ fontSize: 21 }}>
              {formatCardValue(item.value, item.format)}
            </div>
            {(item.computed || item.note) && (
              <div className="muted" style={{ fontSize: 11 }}>
                {[item.computed ? '도우미 계산' : null, item.note]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
            )}
          </div>
        ))}
      </div>
    </CardFrame>
  )
}

export interface TableColumn {
  label: string
  format: CardFormat
}

export function TableView({
  title,
  columns,
  rows,
  total,
}: {
  title: string
  columns: TableColumn[]
  rows: unknown[][]
  total: number
}) {
  const align = (format: CardFormat) =>
    NUMERIC.has(format) ? ('right' as const) : ('left' as const)
  return (
    <CardFrame title={title}>
      <div style={{ overflowX: 'auto' }}>
        <table className="ask-table">
          <thead>
            <tr>
              {columns.map((c, i) => (
                <th key={i} style={{ textAlign: align(c.format) }}>
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, r) => (
              <tr key={r}>
                {columns.map((c, i) => (
                  <td
                    key={i}
                    className={NUMERIC.has(c.format) ? 'num' : undefined}
                    style={{ textAlign: align(c.format) }}
                  >
                    {formatCardValue(row[i], c.format)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {total > rows.length && (
        <div className="muted" style={{ fontSize: 11, marginTop: 6 }}>
          전체 {total}개 중 {rows.length}개
        </div>
      )}
    </CardFrame>
  )
}

export function ShareView({
  title,
  slices,
}: {
  title: string
  slices: { label: string; value: string }[]
}) {
  const total = slices.reduce((sum, s) => sum + Number(s.value), 0)
  const data = slices.map((s, i) => ({
    key: s.label,
    label: s.label,
    value: Number(s.value),
    pct: total > 0 ? (Number(s.value) / total) * 100 : 0,
    color: /^나머지 \d+개$/.test(s.label)
      ? REST_COLOR
      : SERIES_COLORS[i % SERIES_COLORS.length],
  }))
  return (
    <CardFrame title={title}>
      <div className="ask-share">
        <AllocationDonut data={data} size={150} total={shortWon(total)} />
        <ul>
          {data.map((s) => (
            <li key={s.label}>
              <span className="ask-dot" style={{ background: s.color }} />
              <span className="ask-share-label">{s.label}</span>
              <span className="mono">{s.pct.toFixed(1)}%</span>
              <span className="muted num">{readableWon(s.value)}</span>
            </li>
          ))}
        </ul>
      </div>
    </CardFrame>
  )
}

export function TrendView({
  title,
  format,
  series,
}: {
  title: string
  format: CardFormat
  series: TrendSeries[]
}) {
  return (
    <CardFrame title={title}>
      <TrendLines series={series} format={format} />
    </CardFrame>
  )
}

export function TimelineView({
  title,
  items,
}: {
  title: string
  items: { when: string; title: string; detail: string | null }[]
}) {
  return (
    <CardFrame title={title}>
      <ol className="ask-timeline">
        {items.map((item, i) => (
          <li key={i}>
            <div className="mono ask-when">
              {/^\d{4}-\d{2}-\d{2}$/.test(item.when)
                ? formatCardValue(item.when, 'date')
                : item.when}
            </div>
            <div>{item.title}</div>
            {item.detail && (
              <div className="muted" style={{ fontSize: 12 }}>
                {item.detail}
              </div>
            )}
          </li>
        ))}
      </ol>
    </CardFrame>
  )
}

export function ChecklistView({
  title,
  items,
}: {
  title: string
  items: { text: string; detail: string | null }[]
}) {
  return (
    <CardFrame title={title}>
      <ul className="ask-checklist">
        {items.map((item, i) => (
          <li key={i}>
            <div>{item.text}</div>
            {item.detail && (
              <div className="muted" style={{ fontSize: 12 }}>
                {item.detail}
              </div>
            )}
          </li>
        ))}
      </ul>
    </CardFrame>
  )
}

export interface PolicyItem {
  id: string
  title: string
  summary: string
  details: string[]
  conditions: string[]
  source_name: string
  source_url: string
  checked_on: string
  needs_recheck: boolean
  recheck_note: string | null
}

export function PoliciesView({
  title,
  policies,
}: {
  title: string
  policies: PolicyItem[]
}) {
  return (
    <CardFrame title={title}>
      <div style={{ display: 'grid', gap: 14 }}>
        {policies.map((p) => (
          <article key={p.id} className="ask-policy">
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              <strong>{p.title}</strong>
              {p.needs_recheck && (
                <span
                  className="ask-recheck"
                  title={p.recheck_note ?? undefined}
                >
                  재확인 필요
                </span>
              )}
            </div>
            <p>{p.summary}</p>
            {p.needs_recheck && p.recheck_note && (
              <p style={{ color: 'var(--bad)', fontSize: 12 }}>
                {p.recheck_note}
              </p>
            )}
            <details>
              <summary>자세히</summary>
              <ul>
                {p.details.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
              <div className="muted" style={{ fontSize: 12 }}>
                조건: {p.conditions.join(' · ')}
              </div>
            </details>
            <div className="muted" style={{ fontSize: 11 }}>
              <a href={p.source_url} target="_blank" rel="noopener noreferrer">
                {p.source_name}
              </a>
              {' · '}
              {formatCardValue(p.checked_on, 'date')} 확인
            </div>
          </article>
        ))}
      </div>
    </CardFrame>
  )
}

export function StackView({
  asOf,
  children,
}: {
  asOf: string
  children: ReactNode
}) {
  return (
    <div className="ask-cards" data-testid="ask-cards">
      {children}
      <div className="muted" style={{ fontSize: 11 }}>
        {formatCardValue(asOf, 'date')} 조회 기준
      </div>
    </div>
  )
}
