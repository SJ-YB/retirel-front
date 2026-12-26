import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { apiClient } from '../../api'
import ReturnChart from '../../components/charts/ReturnChart'
import type { ReturnPointResponse } from '../../types/networth'
import { fmt } from '../../utils/format'
import { summarizeReturn, toReturnPoints } from './returnTrend'

interface ReturnSectionProps {
  // 조회 시작일(YYYY-MM-DD). null이면 전체 기간.
  start: string | null
  // 헤더에 표시할 구간 이름(예: '6M').
  rangeLabel: string
  isMobile: boolean
}

/**
 * 수익률 추이: 주식 자산의 누적 시간가중수익률(TWR). 매매·입출금의 영향을 뺀 값이라
 * 넣은 돈이 늘어도 수익률만 보인다. 구간 첫날을 0%로 맞춘다.
 */
function ReturnSection({ start, rangeLabel, isMobile }: ReturnSectionProps) {
  const [points, setPoints] = useState<ReturnPointResponse[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setLoading(true)
      setFailed(false)
      try {
        const { data } = await apiClient.get<ReturnPointResponse[]>(
          '/v1/net-worth/return-trend',
          { params: start ? { start } : {} },
        )
        if (!cancelled) setPoints(Array.isArray(data) ? data : [])
      } catch {
        if (!cancelled) {
          setPoints([])
          setFailed(true)
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [start])

  const summary = summarizeReturn(points)

  return (
    <div className="card" style={{ padding: 20 }} aria-label="수익률 추이">
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          marginBottom: 14,
          flexWrap: 'wrap',
          gap: 10,
        }}
      >
        <div>
          <div className="serif" style={{ fontSize: 18 }}>
            수익률 추이
          </div>
          <div className="label-caps" style={{ marginTop: 4 }}>
            TWR · {rangeLabel} · 배당·환율 포함
          </div>
        </div>
        {summary && (
          <div style={{ textAlign: 'right' }}>
            <div className="label-caps" style={{ marginBottom: 4 }}>
              구간 수익률
            </div>
            <div
              className={`serif num ${summary.cumulativePct >= 0 ? 'pos' : 'neg'}`}
              style={{ fontSize: 26 }}
              data-testid="return-cumulative"
            >
              {fmt.pct(summary.cumulativePct)}
            </div>
            {summary.annualizedPct != null && (
              <div
                className="mono"
                style={{ fontSize: 11, color: 'var(--text-2)' }}
                data-testid="return-annualized"
              >
                연평균 {fmt.pct(summary.annualizedPct)}
              </div>
            )}
          </div>
        )}
      </div>

      {points.length >= 2 ? (
        <ReturnChart
          points={toReturnPoints(points)}
          height={isMobile ? 200 : 240}
        />
      ) : (
        <div className="muted" style={{ fontSize: 13 }}>
          {loading
            ? '불러오는 중…'
            : failed
              ? '수익률 추이를 불러오지 못했습니다'
              : '보유 이력이 없습니다'}
        </div>
      )}

      <div style={{ marginTop: 10, fontSize: 12 }}>
        <Link to="/returns" style={{ color: 'var(--accent-hi)' }}>
          연도별 수익률·최대 낙폭·계산 방법은 Returns 탭에서 →
        </Link>
      </div>
      <div className="muted" style={{ fontSize: 11, marginTop: 6 }}>
        시간가중수익률은 날마다 전날 보유 수량 그대로의 평가액 변화를 이어 붙인
        값이라 매수·매도·입출금 시점의 영향이 빠집니다. 원화 기준이며 예수금은
        포함하지 않습니다.
      </div>
    </div>
  )
}

export default ReturnSection
