import { useEffect, useMemo, useState } from 'react'

import { apiClient } from '../api'
import ReturnChart from '../components/charts/ReturnChart'
import PageHeader from '../components/ui/PageHeader'
import { RangeToggle } from '../components/ui/Toggles'
import type { RangeValue } from '../components/ui/Toggles'
import { useIsMobile } from '../hooks/useIsMobile'
import type {
  AnnualizedReturnResponse,
  ReturnPointResponse,
} from '../types/networth'
import { fmt } from '../utils/format'
import { ASSUMED_INFLATION, toRealReturnPct } from './dashboard/withdrawal'
import { summarizeReturn, toReturnPoints } from './dashboard/returnTrend'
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

/**
 * 수익률 상세: 주식 자산의 시간가중수익률(TWR)을 요약·추이·연도별·최대 낙폭으로
 * 보여주고, 무엇을 어떻게 계산했는지와 읽는 법을 설명한다.
 */
function ReturnsPage() {
  const isMobile = useIsMobile()
  const [range, setRange] = useState<RangeValue>('전체')
  const [summary, setSummary] = useState<AnnualizedReturnResponse | null>(null)
  const [points, setPoints] = useState<ReturnPointResponse[]>([])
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
    return () => {
      cancelled = true
    }
  }, [])

  const windowPoints = useMemo(
    () => rebaseFrom(points, startOf(points, range)),
    [points, range],
  )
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
            <ReturnChart
              points={toReturnPoints(windowPoints)}
              height={isMobile ? 220 : 300}
            />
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
                    수익률
                  </th>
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
