import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts'
import type { TooltipContentProps } from 'recharts'
import type {
  ValueType,
  NameType,
} from 'recharts/types/component/DefaultTooltipContent'

import { fmt } from '../../utils/format'

export interface BridgePathBarPoint {
  label: string
  bridge: number
  pension: number
}

const TICK_STYLE = {
  fill: '#4E5870',
  fontFamily: 'JetBrains Mono',
  fontSize: 10,
}

const SERIES = [
  { key: 'bridge', label: '55세 전 자금', color: 'var(--accent)' },
  { key: 'pension', label: '연금 몫', color: 'var(--sky)' },
] as const

function PathTooltip({
  active,
  payload,
}: TooltipContentProps<ValueType, NameType>) {
  if (!active || !payload || payload.length === 0) return null
  const point = payload[0]?.payload as BridgePathBarPoint | undefined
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
      <div className="label-caps" style={{ marginBottom: 4 }}>
        {point.label}
      </div>
      {SERIES.map((s) => (
        <div
          key={s.key}
          style={{ display: 'flex', justifyContent: 'space-between', gap: 16 }}
        >
          <span style={{ color: s.color }}>{s.label}</span>
          <span className="mono">{fmt.won(point[s.key])}</span>
        </div>
      ))}
    </div>
  )
}

/** 연금 수령 시점까지 해마다 55세 전 자금이 줄고 연금 몫이 불어나는 모습. */
function BridgePathBars({
  points,
  height = 160,
}: {
  points: BridgePathBarPoint[]
  height?: number
}) {
  return (
    <div data-testid="bridge-path-chart" style={{ width: '100%', height }}>
      <ResponsiveContainer>
        <BarChart
          data={points}
          margin={{ top: 4, right: 4, bottom: 0, left: 0 }}
        >
          <CartesianGrid stroke="rgba(255,255,255,0.04)" vertical={false} />
          <XAxis
            dataKey="label"
            tick={TICK_STYLE}
            tickLine={false}
            axisLine={false}
            interval="preserveStartEnd"
          />
          <YAxis
            tick={TICK_STYLE}
            tickLine={false}
            axisLine={false}
            width={44}
            tickFormatter={(v: number) => `${Math.round(v / 100_000_000)}억`}
          />
          <Tooltip
            content={PathTooltip}
            cursor={{ fill: 'rgba(255,255,255,0.03)' }}
          />
          {SERIES.map((s) => (
            <Bar key={s.key} dataKey={s.key} stackId="a" fill={s.color} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export default BridgePathBars
