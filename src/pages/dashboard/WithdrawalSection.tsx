import { useEffect, useState } from 'react'
import { Segmented } from 'antd'

import { apiClient } from '../../api'
import type { BridgeResponse } from '../../types/bridge'
import type { MonthlyDividendResponse } from '../../types/dividend'
import type { NetWorthSummaryResponse } from '../../types/networth'
import { fmt } from '../../utils/format'
import { timeUntil } from './bridge'
import { summarize, toMonthlyPoint } from './dividendTrend'
import {
  DEFAULT_WITHDRAWAL_RATE,
  WITHDRAWAL_RATES,
  formatManwon,
  lockedPensionValue,
  planWithdrawal,
  withdrawalBase,
} from './withdrawal'
import type { WithdrawalPlan } from './withdrawal'

interface WithdrawalSectionProps {
  isMobile: boolean
  // 대시보드가 HERO 순자산용으로 받아 둔 값을 그대로 쓴다. 없으면 계산하지 않는다.
  summary: NetWorthSummaryResponse | null
}

interface Dividends {
  last12: number
  estimated12: number
}

function PlanPanel({
  testId,
  title,
  plan,
  baseNote,
}: {
  testId: string
  title: string
  plan: WithdrawalPlan
  baseNote: string
}) {
  return (
    <div
      data-testid={testId}
      style={{
        minWidth: 0,
        padding: '12px 14px',
        border: '1px solid var(--border)',
        borderRadius: 'var(--radius-sm)',
      }}
    >
      <div className="label-caps" style={{ marginBottom: 6 }}>
        {title}
      </div>
      <div
        className="serif num"
        style={{ fontSize: 26, lineHeight: 1.2 }}
        data-testid={`${testId}-monthly`}
      >
        월 {formatManwon(plan.monthly)}
      </div>
      <div style={{ fontSize: 12, marginTop: 4 }}>
        배당 {formatManwon(plan.fromDividends)} + 매도{' '}
        {formatManwon(plan.fromSales)}
      </div>
      {plan.reinvested > 0 && (
        <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
          쓰고 남는 배당 월 {formatManwon(plan.reinvested)}은 재투자
        </div>
      )}
      <div className="mono muted" style={{ fontSize: 11, marginTop: 6 }}>
        기준 자산 {fmt.won(plan.base)}
      </div>
      <div className="muted" style={{ fontSize: 11 }}>
        {baseNote}
      </div>
    </div>
  )
}

/**
 * 인출률 규칙(기본 4%)으로 자산을 꺼내 쓸 때의 한 달 생활비.
 *
 * 기준 자산은 주식 평가액 + 예적금 − 대출 잔액이다(청약·보증금 제외). 배당은
 * 인출액에 더하지 않고 그 안에서 먼저 쓴다. 연금계좌에서 꺼낼 때 세금을 내야
 * 하는 몫은 55세 이후 연금으로 받으므로, 55세 전과 이후를 나눠 보여준다.
 */
function WithdrawalSection({ isMobile, summary }: WithdrawalSectionProps) {
  const [rate, setRate] = useState<number>(DEFAULT_WITHDRAWAL_RATE)
  const [bridge, setBridge] = useState<BridgeResponse | null>(null)
  const [bridgeFailed, setBridgeFailed] = useState(false)
  const [dividends, setDividends] = useState<Dividends | null>(null)
  const [dividendsFailed, setDividendsFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    apiClient
      .get<BridgeResponse>('/v1/bridge')
      .then(({ data }) => {
        if (!cancelled) setBridge(data ?? null)
      })
      .catch(() => {
        if (!cancelled) setBridgeFailed(true)
      })
    apiClient
      .get<MonthlyDividendResponse[]>('/v1/dividends/monthly-trend')
      .then(({ data }) => {
        if (cancelled) return
        const months = Array.isArray(data) ? data.map(toMonthlyPoint) : []
        setDividends({
          last12: summarize(months)?.last12 ?? 0,
          estimated12: months
            .slice(-12)
            .reduce((acc, m) => acc + m.estimated, 0),
        })
      })
      .catch(() => {
        if (!cancelled) setDividendsFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const annualDividends = dividends?.last12 ?? 0
  const base = summary ? withdrawalBase(summary) : null
  // 이미 연금을 받을 수 있는 나이면 나누지 않는다.
  const beforePension =
    bridge != null &&
    (bridge.pension_eligible_date == null ||
      timeUntil(bridge.pension_eligible_date, bridge.as_of) != null)
  const locked = bridge ? lockedPensionValue(bridge.accounts) : 0
  const split = beforePension && locked > 0

  let body
  if (base == null) {
    body = (
      <div className="muted" style={{ fontSize: 13 }}>
        순자산을 불러오면 계산합니다.
      </div>
    )
  } else if (split && bridge) {
    const until = bridge.pension_eligible_date
      ? ` · ${bridge.pension_eligible_date.slice(0, 7).replace('-', '.')}까지`
      : ''
    body = (
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, minmax(0, 1fr))',
          gap: isMobile ? 10 : 16,
        }}
      >
        <PlanPanel
          testId="withdrawal-before"
          title={`만 ${bridge.pension_age}세 전${until}`}
          plan={planWithdrawal(base - locked, annualDividends, rate)}
          baseNote={`55세 이후 연금 몫 ${fmt.won(locked)} 제외`}
        />
        <PlanPanel
          testId="withdrawal-after"
          title={`만 ${bridge.pension_age}세 이후`}
          plan={planWithdrawal(base, annualDividends, rate)}
          baseNote="연금계좌 포함"
        />
      </div>
    )
  } else {
    body = (
      <PlanPanel
        testId="withdrawal-all"
        title="지금 기준"
        plan={planWithdrawal(base, annualDividends, rate)}
        baseNote={
          bridgeFailed
            ? '연금계좌를 불러오지 못해 55세 전후를 나누지 않았습니다'
            : '연금계좌 포함'
        }
      />
    )
  }

  return (
    <div
      className="card"
      style={{ padding: isMobile ? 16 : 20 }}
      aria-label="인출 시뮬레이션"
    >
      <div
        style={{
          display: 'flex',
          flexDirection: isMobile ? 'column' : 'row',
          justifyContent: 'space-between',
          alignItems: isMobile ? 'stretch' : 'flex-start',
          gap: isMobile ? 10 : 16,
          marginBottom: 14,
        }}
      >
        <div>
          <div className="serif" style={{ fontSize: 18 }}>
            인출 시뮬레이션
          </div>
          <div className="label-caps" style={{ marginTop: 4 }}>
            SAFE WITHDRAWAL · 연 {rate}% 꺼내 쓸 때 월 생활비
          </div>
        </div>
        <Segmented
          aria-label="인출률"
          size="small"
          block={isMobile}
          value={rate}
          onChange={(v) => setRate(Number(v))}
          options={WITHDRAWAL_RATES.map((r) => ({
            label: `${r}%`,
            value: r,
          }))}
        />
      </div>

      {body}

      <div
        className="muted"
        style={{ fontSize: 11, marginTop: 12, display: 'grid', gap: 2 }}
      >
        <div>
          기준 자산은 주식 평가액 + 예적금 − 대출 잔액입니다. 주택청약과 임대
          보증금은 뺍니다.
        </div>
        <div data-testid="withdrawal-dividend-note">
          {dividendsFailed
            ? '배당 내역을 불러오지 못해 전액 매도로 계산했습니다.'
            : `배당은 최근 12개월 세후 수령액 ${fmt.won(annualDividends)}${
                dividends && dividends.estimated12 > 0
                  ? `(추정 ${fmt.won(dividends.estimated12)} 포함)`
                  : ''
              }을 인출액 안에서 먼저 씁니다. 계좌를 나누지 않고 합친 값입니다.`}
        </div>
        <div>
          매도 몫은 세전이며 해외 주식 양도세와 55세 이후 연금소득세는 반영하지
          않았습니다.
        </div>
      </div>
    </div>
  )
}

export default WithdrawalSection
