import { useEffect, useState } from 'react'
import { Segmented } from 'antd'

import { apiClient } from '../../api'
import BridgePathBars from '../../components/charts/BridgePathBars'
import type { BridgeResponse } from '../../types/bridge'
import type { MonthlyDividendResponse } from '../../types/dividend'
import type { NetWorthSummaryResponse } from '../../types/networth'
import { fmt } from '../../utils/format'
import { timeUntil } from './bridge'
import { summarize, toMonthlyPoint } from './dividendTrend'
import {
  DEFAULT_REAL_RETURN,
  DEFAULT_WITHDRAWAL_RATE,
  REAL_RETURNS,
  WITHDRAWAL_RATES,
  formatManwon,
  lockedPensionValue,
  planBridgePath,
  planWithdrawal,
  splitByDividends,
  withdrawalBase,
  yearsUntilDepleted,
} from './withdrawal'
import type { BridgePathPlan, WithdrawalPlan } from './withdrawal'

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

function formatYears(years: number): string {
  const months = Math.floor(years * 12)
  const y = Math.floor(months / 12)
  const m = months % 12
  if (y === 0) return `${m}개월`
  return m === 0 ? `${y}년` : `${y}년 ${m}개월`
}

function BridgePathPanel({
  plan,
  bridgeAssets,
  pension,
  years,
  annualDividends,
  simpleMonthly,
  returnPct,
  age,
  pensionAge,
}: {
  plan: BridgePathPlan
  bridgeAssets: number
  pension: number
  years: number
  annualDividends: number
  // 기준 자산 × 인출률로 계산한 월 생활비(브릿지 구간을 보지 않은 값)
  simpleMonthly: number
  returnPct: number
  age: number | null
  pensionAge: number
}) {
  const split = splitByDividends(plan.monthly, annualDividends)
  const depleted = yearsUntilDepleted(
    bridgeAssets,
    simpleMonthly * 12,
    returnPct,
  )
  const last = plan.path.length - 1
  const points = plan.path.map((p, i) => ({
    label:
      i === last ? `${pensionAge}세` : age != null ? `${age + i}세` : `+${i}년`,
    bridge: p.bridge,
    pension: p.pension,
  }))

  return (
    <div
      data-testid="withdrawal-path"
      style={{
        minWidth: 0,
        padding: '12px 14px',
        border: '1px solid var(--border)',
        borderRadius: 'var(--radius-sm)',
        display: 'grid',
        gap: 8,
      }}
    >
      <div>
        <div className="label-caps" style={{ marginBottom: 6 }}>
          {pensionAge}세 전후 같은 생활비 · 연금 수령까지 {formatYears(years)}
        </div>
        <div
          className="serif num"
          style={{ fontSize: 26, lineHeight: 1.2 }}
          data-testid="withdrawal-path-monthly"
        >
          월 {formatManwon(plan.monthly)}
        </div>
        <div style={{ fontSize: 12, marginTop: 4 }}>
          배당 {formatManwon(split.fromDividends)} + 매도{' '}
          {formatManwon(split.fromSales)}
        </div>
        {split.reinvested > 0 && (
          <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
            쓰고 남는 배당 월 {formatManwon(split.reinvested)}은 재투자
          </div>
        )}
      </div>

      <div
        data-testid="withdrawal-path-limit"
        style={{
          fontSize: 12,
          color: plan.limitedBy === 'bridge' ? 'var(--bad)' : 'var(--text-2)',
        }}
      >
        {plan.limitedBy === 'bridge'
          ? `${pensionAge}세 전 자금이 병목입니다. ${pensionAge}세 이후만 보면 월 ${formatManwon(plan.totalCap / 12)}까지 쓸 수 있습니다.`
          : `${pensionAge}세 전 자금은 버팁니다. 연금 수령 때 ${fmt.won(plan.bridgeLeft)}이 남습니다.`}
      </div>
      {depleted != null && depleted < years && (
        <div
          data-testid="withdrawal-path-depletion"
          style={{ fontSize: 12, color: 'var(--bad)' }}
        >
          기준 자산 × 인출률대로 월 {formatManwon(simpleMonthly)}씩 쓰면{' '}
          {pensionAge}세 전 자금이 {formatYears(depleted)} 뒤 바닥납니다.
        </div>
      )}

      <BridgePathBars points={points} />

      <div className="mono muted" style={{ fontSize: 11 }}>
        {pensionAge}세 전 자금 {fmt.won(bridgeAssets)} · 연금 몫{' '}
        {fmt.won(pension)} → 연금 수령 때 전체 {fmt.won(plan.wealthAtPension)}
      </div>
    </div>
  )
}

/**
 * 인출률 규칙(기본 4%)으로 자산을 꺼내 쓸 때의 한 달 생활비.
 *
 * 기준 자산은 주식 평가액 + 예적금 − 대출 잔액이다(청약·보증금 제외). 배당은
 * 인출액에 더하지 않고 그 안에서 먼저 쓴다. 연금계좌에서 꺼낼 때 세금을 내야
 * 하는 몫은 55세 이후 연금으로 받으므로, 연금 수령 전에는 나머지 자산으로만
 * 버텨야 한다. 그래서 연금 수령 시점까지를 연도별로 따져(planBridgePath) 55세
 * 전후로 똑같이 쓸 수 있는 생활비를 구한다.
 */
function WithdrawalSection({ isMobile, summary }: WithdrawalSectionProps) {
  const [rate, setRate] = useState<number>(DEFAULT_WITHDRAWAL_RATE)
  const [realReturn, setRealReturn] = useState<number>(DEFAULT_REAL_RETURN)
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
  // 연금 수령까지 남은 기간. 생년월일이 없거나 이미 지났으면 null이다.
  const untilPension =
    bridge?.pension_eligible_date != null
      ? timeUntil(bridge.pension_eligible_date, bridge.as_of)
      : null
  const years = untilPension ? untilPension.years + untilPension.months / 12 : 0
  const locked = bridge ? lockedPensionValue(bridge.accounts) : 0
  const split = untilPension != null && locked > 0

  let body
  if (base == null) {
    body = (
      <div className="muted" style={{ fontSize: 13 }}>
        순자산을 불러오면 계산합니다.
      </div>
    )
  } else if (split && bridge) {
    const bridgeAssets = base - locked
    body = (
      <BridgePathPanel
        plan={planBridgePath(bridgeAssets, locked, years, rate, realReturn)}
        bridgeAssets={bridgeAssets}
        pension={locked}
        years={years}
        annualDividends={annualDividends}
        simpleMonthly={planWithdrawal(base, 0, rate).monthly}
        returnPct={realReturn}
        age={bridge.age}
        pensionAge={bridge.pension_age}
      />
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
            : bridge?.pension_eligible_date == null
              ? '생년월일을 입력하면 55세 전후를 나눠 계산합니다'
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
        <div
          style={{
            display: 'grid',
            gap: 6,
            justifyItems: isMobile ? 'stretch' : 'end',
          }}
        >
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
          {split && (
            <Segmented
              aria-label="실질 수익률"
              size="small"
              block={isMobile}
              value={realReturn}
              onChange={(v) => setRealReturn(Number(v))}
              options={REAL_RETURNS.map((r) => ({
                label: `수익 ${r}%`,
                value: r,
              }))}
            />
          )}
        </div>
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
        {split && (
          <div>
            연금 수령 전에는 연금 몫을 뺀 자산에서만 꺼내 쓰고, 연금 몫은 손대지
            않고 불어난다고 봅니다. 수익률은 물가를 뺀 실질 수익률이며 매년
            같다고 가정합니다.
          </div>
        )}
        <div>
          매도 몫은 세전이며 해외 주식 양도세와 55세 이후 연금소득세는 반영하지
          않았습니다.
        </div>
      </div>
    </div>
  )
}

export default WithdrawalSection
