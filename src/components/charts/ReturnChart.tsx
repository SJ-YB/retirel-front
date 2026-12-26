import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts'
import type { TooltipContentProps } from 'recharts'
import type {
  ValueType,
  NameType,
} from 'recharts/types/component/DefaultTooltipContent'

import { fmt } from '../../utils/format'

export interface ReturnChartPoint {
  date: string
  // 누적 수익률(%)
  pct: number
}

const TICK_STYLE = {
  fill: '#4E5870',
  fontFamily: 'JetBrains Mono',
  fontSize: 10,
}

function ReturnTooltip({
  active,
  payload,
}: TooltipContentProps<ValueType, NameType>) {
  if (!active || !payload || payload.length === 0) return null
  const point = payload[0]?.payload as ReturnChartPoint | undefined
  if (!point) return null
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
      <div className="label-caps" style={{ marginBottom: 2 }}>
        {fmt.dateYmd(point.date)}
      </div>
      <div className={`mono ${point.pct >= 0 ? 'pos' : 'neg'}`}>
        {fmt.pct(point.pct)}
      </div>
    </div>
  )
}

/** 구간 첫날을 0%로 둔 누적 수익률 선 그래프. 0% 기준선을 함께 그린다. */
function ReturnChart({
  points,
  height = 240,
}: {
  points: ReturnChartPoint[]
  height?: number
}) {
  return (
    <div data-testid="return-chart" style={{ width: '100%', height }}>
      <ResponsiveContainer>
        <LineChart
          data={points}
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
          <Tooltip
            content={ReturnTooltip}
            cursor={{
              stroke: 'rgba(255,255,255,0.2)',
              strokeWidth: 1,
              strokeDasharray: '2 3',
            }}
          />
          <Line
            type="monotone"
            dataKey="pct"
            stroke="#7CB8F5"
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 4, fill: '#7CB8F5', stroke: '#0B1220' }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

export default ReturnChart
