import { useEffect, useMemo, useState } from 'react'

import { apiClient } from '../api'
import MultiReturnChart from '../components/charts/MultiReturnChart'
import type { ReturnSeries } from '../components/charts/returnSeries'
import PageHeader from '../components/ui/PageHeader'
import { RangeToggle } from '../components/ui/Toggles'
import type { RangeValue } from '../components/ui/Toggles'
import { useIsMobile } from '../hooks/useIsMobile'
import type {
  AnnualizedReturnResponse,
  BenchmarkTrendResponse,
  ReturnPointResponse,
} from '../types/networth'
import { fmt } from '../utils/format'
import { ASSUMED_INFLATION, toRealReturnPct } from './dashboard/withdrawal'
import { summarizeReturn, toReturnPoints } from './dashboard/returnTrend'
import type { YearReturn } from './returns/analysis'
import { maxDrawdown, rebaseFrom, yearlyReturns } from './returns/analysis'
import ReturnsGuide from './returns/ReturnsGuide'

const RANGE_DAYS: Record<RangeValue, number | null> = {
  '1M': 30,
  '3M': 91,
  '6M': 182,
  '1Y': 365,
  전체: null,
}

/** 마지막 점 기준으로 구간 시작일을 구한다(데이터가 끝난 날부터 거꾸로). */
function startOf(
  points: ReturnPointResponse[],
  range: RangeValue,
): string | null {
  const days = RANGE_DAYS[range]
  if (days == null || points.length === 0) return null
  const end = new Date(points[points.length - 1].date)
  end.setDate(end.getDate() - days)
  return end.toISOString().slice(0, 10)
}

function Stat({
  label,
  value,
  sub,
  tone,
  testId,
}: {
  label: string
  value: string
  sub?: string
  tone?: 'pos' | 'neg'
  testId: string
}) {
  return (
    <div
      data-testid={testId}
      style={{
        border: '1px solid var(--border)',
        borderRadius: 'var(--radius-sm)',
        padding: '12px 14px',
        minWidth: 0,
      }}
    >
      <div className="label-caps" style={{ marginBottom: 6 }}>
        {label}
      </div>
      <div className={`serif num ${tone ?? ''}`} style={{ fontSize: 24 }}>
        {value}
      </div>
      {sub && (
        <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>
          {sub}
        </div>
      )}
    </div>
  )
}

const tone = (n: number) => (n >= 0 ? 'pos' : 'neg')

const OURS = { key: 'ours', name: '우리 자산', color: '#F5C26B' }
const BENCHMARK_COLORS: Record<string, string> = {
  sp500: '#7CB8F5',
  kospi200: '#B89BF0',
}

interface Line {
  key: string
  name: string
  color: string
  points: ReturnPointResponse[]
}

const CELL = { padding: '6px 4px', textAlign: 'right' } as const

/**
 * 수익률 상세: 주식 자산의 시간가중수익률(TWR)을 요약·추이·연도별·최대 낙폭으로
 * 보여주고, 무엇을 어떻게 계산했는지와 읽는 법을 설명한다.
 */
function ReturnsPage() {
  const isMobile = useIsMobile()
  const [range, setRange] = useState<RangeValue>('전체')
  const [summary, setSummary] = useState<AnnualizedReturnResponse | null>(null)
  const [points, setPoints] = useState<ReturnPointResponse[]>([])
  const [benchmarks, setBenchmarks] = useState<BenchmarkTrendResponse[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    Promise.all([
      apiClient.get<AnnualizedReturnResponse | null>(
        '/v1/net-worth/annualized-return',
      ),
      apiClient.get<ReturnPointResponse[]>('/v1/net-worth/return-trend'),
    ])
      .then(([annual, trend]) => {
        if (cancelled) return
        setSummary(annual.data ?? null)
        setPoints(Array.isArray(trend.data) ? trend.data : [])
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    // 벤치마크는 비교용이라 실패해도 우리 자산은 보여준다.
    apiClient
      .get<BenchmarkTrendResponse[]>('/v1/net-worth/benchmark-trend')
      .then(({ data }) => {
        if (!cancelled) setBenchmarks(Array.isArray(data) ? data : [])
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  const windowStart = startOf(points, range) ?? points[0]?.date ?? null
  const windowPoints = useMemo(
    () => rebaseFrom(points, windowStart),
    [points, windowStart],
  )
  // 우리 자산과 같은 날 시작하도록 맞춘 비교선. 첫 보유일 기준 전체 구간도 함께.
  const lines: Line[] = useMemo(
    () =>
      benchmarks
        .filter((b) => b.points.length > 0)
        .map((b) => ({
          key: b.key,
          name: b.name,
          color: BENCHMARK_COLORS[b.key] ?? '#A7B0C2',
          points: b.points,
        })),
    [benchmarks],
  )
  const windowLines: Line[] = [
    { ...OURS, points: windowPoints },
    ...lines.map((l) => ({ ...l, points: rebaseFrom(l.points, windowStart) })),
  ]
  const chartSeries: ReturnSeries[] = windowLines.map((l) => ({
    key: l.key,
    name: l.name,
    color: l.color,
    points: toReturnPoints(l.points),
  }))
  const benchmarkYears = useMemo(() => {
    const start = points[0]?.date ?? null
    return lines.map((l) => ({
      key: l.key,
      name: l.name,
      byYear: new Map<number, YearReturn>(
        yearlyReturns(rebaseFrom(l.points, start)).map((y) => [y.year, y]),
      ),
    }))
  }, [lines, points])
  const windowSummary = summarizeReturn(windowPoints)
  const years = useMemo(() => yearlyReturns(points), [points])
  const drawdown = useMemo(() => maxDrawdown(points), [points])
  const real = summary != null ? toRealReturnPct(summary.annualized) : null

  const pad = isMobile ? '0 18px 100px' : '0 28px 32px'

  return (
    <>
      <PageHeader
        title="Returns"
        meta="시간가중수익률 · 원화 · 배당·환율 포함 · 세전"
      />
      <div style={{ padding: pad, display: 'grid', gap: 16 }}>
        {failed && (
          <div className="card muted" style={{ padding: 20, fontSize: 13 }}>
            수익률을 불러오지 못했습니다.
          </div>
        )}
        {loading && (
          <div className="card muted" style={{ padding: 20, fontSize: 13 }}>
            불러오는 중…
          </div>
        )}

        {summary && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(4, 1fr)',
              gap: 10,
            }}
          >
            <Stat
              testId="returns-annualized"
              label="연평균 · 명목"
              value={fmt.pct(summary.annualized * 100)}
              tone={tone(summary.annualized)}
              sub="복리 기준"
            />
            <Stat
              testId="returns-real"
              label="연평균 · 실질"
              value={real != null ? fmt.pct(real) : '—'}
              tone={real != null ? tone(real) : undefined}
              sub={`물가 ${ASSUMED_INFLATION}% 차감 · 시뮬레이션에 사용`}
            />
            <Stat
              testId="returns-cumulative"
              label="누적"
              value={fmt.pct(summary.cumulative * 100)}
              tone={tone(summary.cumulative)}
              sub={`${fmt.dateYmd(summary.start)}부터 ${summary.years.toFixed(1)}년`}
            />
            <Stat
              testId="returns-drawdown"
              label="최대 낙폭"
              value={drawdown ? fmt.pct(drawdown.value * 100) : '—'}
              tone={drawdown ? 'neg' : undefined}
              sub={
                drawdown
                  ? `${fmt.dateYmd(drawdown.peak)} 고점 → ${fmt.dateYmd(drawdown.trough)}${
                      drawdown.recovered
                        ? ` · ${fmt.dateYmd(drawdown.recovered)} 회복`
                        : ' · 아직 회복 전'
                    }`
                  : undefined
              }
            />
          </div>
        )}
        {!loading && !failed && !summary && points.length > 0 && (
          <div className="card muted" style={{ padding: 16, fontSize: 12 }}>
            보유 기간이 1년이 안 돼 연평균은 아직 계산하지 않습니다.
          </div>
        )}

        {windowPoints.length >= 2 && (
          <div
            className="card"
            style={{ padding: 20 }}
            aria-label="누적 수익률 추이"
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                gap: 10,
                flexWrap: 'wrap',
                marginBottom: 12,
              }}
            >
              <div>
                <div className="serif" style={{ fontSize: 18 }}>
                  누적 수익률 추이
                </div>
                <div className="label-caps" style={{ marginTop: 4 }}>
                  {range} · 구간 첫날 0%
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <RangeToggle value={range} onChange={setRange} />
                {windowSummary && (
                  <div className="mono" style={{ fontSize: 12, marginTop: 6 }}>
                    구간{' '}
                    <span
                      className={tone(windowSummary.cumulativePct)}
                      data-testid="returns-window"
                    >
                      {fmt.pct(windowSummary.cumulativePct)}
                    </span>
                    {windowSummary.annualizedPct != null &&
                      ` · 연 ${fmt.pct(windowSummary.annualizedPct)}`}
                  </div>
                )}
              </div>
            </div>
            <MultiReturnChart
              series={chartSeries}
              height={isMobile ? 240 : 320}
            />
          </div>
        )}

        {windowPoints.length >= 2 && lines.length > 0 && (
          <div className="card" style={{ padding: 20 }} aria-label="지수 비교">
            <div className="serif" style={{ fontSize: 18 }}>
              지수와 비교
            </div>
            <div
              className="label-caps"
              style={{ marginTop: 4, marginBottom: 10 }}
            >
              {range} · {windowPoints[0] && fmt.dateYmd(windowPoints[0].date)}
              부터 · 원화 · 배당 재투자
            </div>
            <table
              data-testid="returns-compare"
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                fontSize: 13,
              }}
            >
              <thead>
                <tr className="label-caps">
                  <th style={{ ...CELL, textAlign: 'left' }}>대상</th>
                  <th style={CELL}>구간 수익률</th>
                  <th style={CELL}>연평균</th>
                  <th style={CELL}>최대 낙폭</th>
                </tr>
              </thead>
              <tbody>
                {windowLines.map((l) => {
                  const s = summarizeReturn(l.points)
                  const dd = maxDrawdown(l.points)
                  return (
                    <tr
                      key={l.key}
                      data-testid={`returns-compare-${l.key}`}
                      style={{ borderTop: '1px solid var(--border)' }}
                    >
                      <td
                        style={{ ...CELL, textAlign: 'left', color: l.color }}
                      >
                        {l.name}
                      </td>
                      <td
                        className={`mono ${s ? tone(s.cumulativePct) : ''}`}
                        style={CELL}
                      >
                        {s ? fmt.pct(s.cumulativePct) : '—'}
                      </td>
                      <td className="mono" style={CELL}>
                        {s?.annualizedPct != null
                          ? fmt.pct(s.annualizedPct)
                          : '—'}
                      </td>
                      <td className="mono neg" style={CELL}>
                        {dd ? fmt.pct(dd.value * 100) : '—'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            <div className="muted" style={{ fontSize: 11, marginTop: 8 }}>
              지수는 SPY(S&amp;P 500)와 KODEX 200(KOSPI 200) ETF의 수정 종가로
              계산합니다. 달러 ETF는 그날 환율로 원화로 바꿉니다. 연평균은
              구간이 1년 이상일 때만 냅니다.
            </div>
          </div>
        )}

        {years.length > 0 && (
          <div
            className="card"
            style={{ padding: 20 }}
            aria-label="연도별 수익률"
          >
            <div className="serif" style={{ fontSize: 18, marginBottom: 10 }}>
              연도별 수익률
            </div>
            <table
              data-testid="returns-yearly"
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                fontSize: 13,
              }}
            >
              <thead>
                <tr className="label-caps">
                  <th style={{ textAlign: 'left', padding: '6px 4px' }}>
                    연도
                  </th>
                  <th style={{ textAlign: 'left', padding: '6px 4px' }}>
                    기간
                  </th>
                  <th style={{ textAlign: 'right', padding: '6px 4px' }}>
                    우리 자산
                  </th>
                  {benchmarkYears.map((b) => (
                    <th
                      key={b.key}
                      style={{ textAlign: 'right', padding: '6px 4px' }}
                    >
                      {b.name.split(' (')[0]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[...years].reverse().map((y) => (
                  <tr
                    key={y.year}
                    style={{ borderTop: '1px solid var(--border)' }}
                  >
                    <td style={{ padding: '6px 4px' }}>
                      {y.year}
                      {y.partial && (
                        <span className="muted" style={{ fontSize: 11 }}>
                          {' '}
                          (일부)
                        </span>
                      )}
                    </td>
                    <td
                      className="mono muted"
                      style={{ padding: '6px 4px', fontSize: 11 }}
                    >
                      {fmt.dateYmd(y.from)} → {fmt.dateYmd(y.to)}
                    </td>
                    <td
                      className={`mono ${tone(y.value)}`}
                      style={{ padding: '6px 4px', textAlign: 'right' }}
                    >
                      {fmt.pct(y.value * 100)}
                    </td>
                    {benchmarkYears.map((b) => {
                      const other = b.byYear.get(y.year)
                      return (
                        <td
                          key={b.key}
                          className={`mono ${other ? tone(other.value) : ''}`}
                          style={{ padding: '6px 4px', textAlign: 'right' }}
                        >
                          {other ? fmt.pct(other.value * 100) : '—'}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <ReturnsGuide />
      </div>
    </>
  )
}

export default ReturnsPage
