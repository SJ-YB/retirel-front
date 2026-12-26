import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  Legend,
} from 'recharts'
import type { TooltipContentProps } from 'recharts'
import type {
  ValueType,
  NameType,
} from 'recharts/types/component/DefaultTooltipContent'

import { fmt } from '../../utils/format'
import { mergeSeries } from './returnSeries'
import type { ReturnSeries, Row } from './returnSeries'

const TICK_STYLE = {
  fill: '#4E5870',
  fontFamily: 'JetBrains Mono',
  fontSize: 10,
}

function makeTooltip(series: ReturnSeries[]) {
  return function MultiTooltip({
    active,
    payload,
  }: TooltipContentProps<ValueType, NameType>) {
    if (!active || !payload || payload.length === 0) return null
    const row = payload[0]?.payload as Row | undefined
    if (!row) return null
    return (
      <div
        style={{
          background: 'rgba(11,18,32,0.95)',
          border: '1px solid rgba(255,255,255,0.10)',
          borderRadius: 8,
          padding: '8px 12px',
          fontSize: 12,
          whiteSpace: 'nowrap',
        }}
      >
        <div className="label-caps" style={{ marginBottom: 4 }}>
          {fmt.dateYmd(row.date)}
        </div>
        {series.map((s) =>
          typeof row[s.key] === 'number' ? (
            <div
              key={s.key}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                gap: 16,
              }}
            >
              <span style={{ color: s.color }}>{s.name}</span>
              <span className="mono">{fmt.pct(row[s.key] as number)}</span>
            </div>
          ) : null,
        )}
      </div>
    )
  }
}

/** 여러 누적 수익률을 한 그래프에 겹쳐 그린다. 0% 기준선을 함께 그린다. */
function MultiReturnChart({
  series,
  height = 300,
}: {
  series: ReturnSeries[]
  height?: number
}) {
  const rows = mergeSeries(series)
  return (
    <div data-testid="multi-return-chart" style={{ width: '100%', height }}>
      <ResponsiveContainer>
        <LineChart
          data={rows}
          margin={{ top: 16, right: 16, bottom: 0, left: 0 }}
        >
          <CartesianGrid stroke="rgba(255,255,255,0.04)" vertical={false} />
          <XAxis
            dataKey="date"
            tick={TICK_STYLE}
            axisLine={false}
            tickLine={false}
            minTickGap={40}
            tickFormatter={(value: string) => value.slice(2).replace(/-/g, '.')}
          />
          <YAxis
            tickFormatter={(v: number) => `${Math.round(v)}%`}
            domain={['dataMin', 'dataMax']}
            axisLine={false}
            tickLine={false}
            tick={TICK_STYLE}
            width={48}
          />
          <ReferenceLine y={0} stroke="rgba(255,255,255,0.25)" />
          <Tooltip content={makeTooltip(series)} />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          {series.map((s, i) => (
            <Line
              key={s.key}
              type="monotone"
              dataKey={s.key}
              name={s.name}
              stroke={s.color}
              strokeWidth={i === 0 ? 2.2 : 1.4}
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

export default MultiReturnChart
