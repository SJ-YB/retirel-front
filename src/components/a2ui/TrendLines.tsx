import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { formatCardValue, shortWon } from './format'
import type { CardFormat } from './format'
import { SERIES_COLORS } from './palette'

export interface TrendSeries {
  label: string
  points: { x: string; y: number }[]
}

const TICK_STYLE = {
  fill: 'var(--text-3)',
  fontFamily: 'JetBrains Mono',
  fontSize: 10,
}

function axisLabel(value: number, format: CardFormat): string {
  if (format === 'krw') return shortWon(value)
  if (format === 'percent') return `${Math.round(value * 100)}%`
  return value.toLocaleString('en-US', { notation: 'compact' })
}

/** 가로축 값이 같은 점끼리 한 행으로 묶는다. */
function toRows(series: TrendSeries[]) {
  const rows = new Map<string, Record<string, string | number>>()
  series.forEach((s, i) =>
    s.points.forEach(({ x, y }) => {
      const row = rows.get(x) ?? { x }
      row[`s${i}`] = y
      rows.set(x, row)
    }),
  )
  return [...rows.values()].sort((a, b) =>
    String(a.x).localeCompare(String(b.x)),
  )
}

function TrendLines({
  series,
  format,
}: {
  series: TrendSeries[]
  format: CardFormat
}) {
  return (
    <div style={{ width: '100%', height: 220 }}>
      <ResponsiveContainer>
        <LineChart
          data={toRows(series)}
          margin={{ top: 8, right: 28, bottom: 0, left: 0 }}
        >
          <CartesianGrid stroke="rgba(255,255,255,0.04)" vertical={false} />
          <XAxis
            dataKey="x"
            tick={TICK_STYLE}
            axisLine={false}
            tickLine={false}
            minTickGap={40}
            tickFormatter={(v: string) =>
              /^\d{4}-/.test(v) ? v.slice(2).replace(/-/g, '.') : v
            }
          />
          <YAxis
            tick={TICK_STYLE}
            axisLine={false}
            tickLine={false}
            width={52}
            domain={['auto', 'auto']}
            tickFormatter={(v: number) => axisLabel(v, format)}
          />
          <Tooltip
            formatter={(v) => formatCardValue(v, format)}
            contentStyle={{
              background: 'rgba(11,18,32,0.95)',
              border: '1px solid var(--border-hi)',
              borderRadius: 8,
              fontSize: 12,
            }}
          />
          {series.length > 1 && <Legend wrapperStyle={{ fontSize: 11 }} />}
          {series.map((s, i) => (
            <Line
              key={s.label}
              type="monotone"
              dataKey={`s${i}`}
              name={s.label}
              stroke={SERIES_COLORS[i % SERIES_COLORS.length]}
              strokeWidth={i === 0 ? 2.2 : 1.6}
              dot={false}
              connectNulls
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

export default TrendLines
