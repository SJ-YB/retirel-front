import { useEffect, useState } from 'react'
import { InputNumber, Segmented } from 'antd'

import { apiClient } from '../../api'
import type { BridgeResponse } from '../../types/bridge'
import type {
  AnnualizedReturnResponse,
  NetWorthSummaryResponse,
} from '../../types/networth'
import { readStoredNumber, writeStoredNumber } from '../../utils/storedNumber'
import { timeUntil } from './bridge'
import {
  ASSUMED_INFLATION,
  DEFAULT_RETURN_BASIS,
  DEFAULT_WITHDRAWAL_RATE,
  US_INDEX_REAL_RETURN,
  WITHDRAWAL_RATES,
  firstRowMeeting,
  formatManwon,
  lockedPensionValue,
  planRetirementTimeline,
  toRealReturnPct,
  withdrawalBase,
} from './withdrawal'
import type { RetirementRow, ReturnBasis } from './withdrawal'

// 이 브라우저에만 저장한다. 일반 계좌 투자액은 처음엔 리밸런싱 카드의 '이번 달
// 적립액'을 가져다 쓴다.
const INVEST_KEY = 'retirel.retirement.monthlyInvest'
const PENSION_KEY = 'retirel.retirement.monthlyPension'
const TARGET_KEY = 'retirel.retirement.targetMonthly'
const REBALANCE_CONTRIBUTION_KEY = 'retirel.allocation.monthlyContribution'

interface RetirementTimingSectionProps {
  isMobile: boolean
  summary: NetWorthSummaryResponse | null
}

function MoneyInput({
  label,
  value,
  onChange,
}: {
  label: string
  value: number | null
  onChange: (v: number | null) => void
}) {
  return (
    <label style={{ display: 'grid', gap: 4, fontSize: 12, minWidth: 0 }}>
      <span className="label-caps">{label}</span>
      <InputNumber<number>
        aria-label={label}
        placeholder="금액(원)"
        min={0}
        precision={0}
        value={value}
        onChange={(v) => onChange(v)}
        formatter={(v) => (v ? Number(v).toLocaleString('en-US') : '')}
        parser={(v) => Number((v ?? '').replace(/[^\d]/g, ''))}
        style={{ width: '100%' }}
      />
    </label>
  )
}

function limitLabel(row: RetirementRow): string {
  if (row.yearsToPension === 0) return '연금 수령 중'
  return row.plan.limitedBy === 'bridge' ? '55세 전 자금' : '전체 자산'
}

/**
 * 은퇴 시점 시뮬레이션: 지금 은퇴하지 않고 몇 년 더 일하며 투자하면 55세 전후로
 * 똑같이 쓸 수 있는 월 생활비가 얼마로 늘어나는지. 인출 시뮬레이션(지금 은퇴 가정)과
 * 같은 계산(planBridgePath)을 은퇴 시점의 자산에 적용한다. 목표 생활비를 넣으면
 * 그 금액을 처음 넘는 은퇴 시점을 찾는다.
 */
function RetirementTimingSection({
  isMobile,
  summary,
}: RetirementTimingSectionProps) {
  const [rate, setRate] = useState<number>(DEFAULT_WITHDRAWAL_RATE)
  const [basis, setBasis] = useState<ReturnBasis>(DEFAULT_RETURN_BASIS)
  const [invest, setInvest] = useState<number | null>(() =>
    readStoredNumber(
      INVEST_KEY,
      readStoredNumber(REBALANCE_CONTRIBUTION_KEY, null),
    ),
  )
  const [pensionIn, setPensionIn] = useState<number | null>(() =>
    readStoredNumber(PENSION_KEY, null),
  )
  const [target, setTarget] = useState<number | null>(() =>
    readStoredNumber(TARGET_KEY, null),
  )
  const [bridge, setBridge] = useState<BridgeResponse | null>(null)
  const [bridgeFailed, setBridgeFailed] = useState(false)
  const [portfolioReturn, setPortfolioReturn] =
    useState<AnnualizedReturnResponse | null>(null)

  useEffect(() => writeStoredNumber(INVEST_KEY, invest), [invest])
  useEffect(() => writeStoredNumber(PENSION_KEY, pensionIn), [pensionIn])
  useEffect(() => writeStoredNumber(TARGET_KEY, target), [target])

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
      .get<AnnualizedReturnResponse | null>('/v1/net-worth/annualized-return')
      .then(({ data }) => {
        if (!cancelled) setPortfolioReturn(data ?? null)
      })
      .catch(() => {
        // 못 읽으면 미국 지수 기준만 고를 수 있다.
      })
    return () => {
      cancelled = true
    }
  }, [])

  const portfolioReal =
    portfolioReturn != null ? toRealReturnPct(portfolioReturn.annualized) : null
  const effectiveBasis: ReturnBasis =
    basis === 'portfolio' && portfolioReal != null ? 'portfolio' : 'index'
  const realReturn =
    effectiveBasis === 'portfolio' && portfolioReal != null
      ? portfolioReal
      : US_INDEX_REAL_RETURN

  const base = summary ? withdrawalBase(summary) : null
  const untilPension =
    bridge?.pension_eligible_date != null
      ? timeUntil(bridge.pension_eligible_date, bridge.as_of)
      : null
  const years = untilPension ? untilPension.years + untilPension.months / 12 : 0
  const locked = bridge ? lockedPensionValue(bridge.accounts) : 0

  const rows =
    base != null && bridge?.pension_eligible_date != null
      ? planRetirementTimeline({
          bridgeAssets: base - locked,
          pension: locked,
          yearsToPension: years,
          monthlyInvest: invest ?? 0,
          monthlyPension: pensionIn ?? 0,
          ratePct: rate,
          returnPct: realReturn,
        })
      : null
  const goal = target != null && target > 0 ? target : null
  const hit = rows && goal != null ? firstRowMeeting(rows, goal) : null
  const ageAt = (delay: number) =>
    bridge?.age != null ? `만 ${bridge.age + delay}세` : '—'

  let body
  if (base == null) {
    body = (
      <div className="muted" style={{ fontSize: 13 }}>
        순자산을 불러오면 계산합니다.
      </div>
    )
  } else if (!bridge) {
    body = (
      <div className="muted" style={{ fontSize: 13 }}>
        {bridgeFailed ? '연금계좌를 불러오지 못했습니다.' : '불러오는 중…'}
      </div>
    )
  } else if (!rows) {
    body = (
      <div className="muted" style={{ fontSize: 13 }}>
        생년월일을 입력하면 계산합니다(브릿지 카드에서 입력).
      </div>
    )
  } else {
    body = (
      <div style={{ display: 'grid', gap: 12 }}>
        {goal != null && (
          <div
            data-testid="retirement-goal"
            style={{
              fontSize: 14,
              color: hit ? 'var(--text)' : 'var(--bad)',
            }}
          >
            {hit
              ? hit.delay === 0
                ? `월 ${formatManwon(goal)}은 지금 은퇴해도 쓸 수 있습니다.`
                : `월 ${formatManwon(goal)}을 쓰려면 ${hit.delay}년 더 일하고 ${ageAt(hit.delay)}에 은퇴하면 됩니다.`
              : `월 ${formatManwon(goal)}은 ${rows.length - 1}년 안에는 어렵습니다.`}
          </div>
        )}
        <div style={{ overflowX: 'auto' }}>
          <table
            data-testid="retirement-table"
            style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}
          >
            <thead>
              <tr className="label-caps" style={{ textAlign: 'right' }}>
                <th style={{ textAlign: 'left', padding: '4px 6px' }}>은퇴</th>
                <th style={{ padding: '4px 6px' }}>나이</th>
                <th style={{ padding: '4px 6px' }}>월 생활비</th>
                <th style={{ padding: '4px 6px' }}>병목</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const highlight = hit?.delay === row.delay
                return (
                  <tr
                    key={row.delay}
                    data-testid={`retirement-row-${row.delay}`}
                    style={{
                      textAlign: 'right',
                      borderTop: '1px solid var(--border)',
                      background: highlight ? 'var(--accent-dim)' : undefined,
                      color: highlight ? 'var(--accent-hi)' : undefined,
                    }}
                  >
                    <td style={{ textAlign: 'left', padding: '4px 6px' }}>
                      {row.delay === 0 ? '지금' : `${row.delay}년 뒤`}
                    </td>
                    <td style={{ padding: '4px 6px' }}>{ageAt(row.delay)}</td>
                    <td className="mono" style={{ padding: '4px 6px' }}>
                      월 {formatManwon(row.plan.monthly)}
                    </td>
                    <td
                      className="muted"
                      style={{ padding: '4px 6px', whiteSpace: 'nowrap' }}
                    >
                      {limitLabel(row)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    )
  }

  return (
    <div
      className="card"
      style={{ padding: isMobile ? 16 : 20 }}
      aria-label="은퇴 시점 시뮬레이션"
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
            은퇴 시점 시뮬레이션
          </div>
          <div className="label-caps" style={{ marginTop: 4 }}>
            RETIRE LATER · 더 일하며 모으면 월 생활비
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
          <Segmented
            aria-label="수익률 기준"
            size="small"
            block={isMobile}
            value={effectiveBasis}
            onChange={(v) => setBasis(v as ReturnBasis)}
            options={[
              {
                label:
                  portfolioReal != null
                    ? `우리 자산 ${portfolioReal.toFixed(1)}%`
                    : '우리 자산',
                value: 'portfolio',
                disabled: portfolioReal == null,
              },
              { label: `미국 지수 ${US_INDEX_REAL_RETURN}%`, value: 'index' },
            ]}
          />
        </div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, minmax(0, 1fr))',
          gap: 10,
          marginBottom: 14,
        }}
      >
        <MoneyInput
          label="월 투자액 · 일반"
          value={invest}
          onChange={setInvest}
        />
        <MoneyInput
          label="월 납입 · 연금계좌"
          value={pensionIn}
          onChange={setPensionIn}
        />
        <MoneyInput
          label="목표 월 생활비"
          value={target}
          onChange={setTarget}
        />
      </div>

      {body}

      <div
        className="muted"
        style={{ fontSize: 11, marginTop: 12, display: 'grid', gap: 2 }}
      >
        <div>
          은퇴 전에는 꺼내 쓰지 않고 매달 투자한다고 봅니다. 일반 계좌 투자는
          55세 전 자금에, 연금계좌 납입은 55세 이후 연금 몫에 더하며, 투자액은
          물가만큼 늘려 간다고 가정합니다.
        </div>
        <div>
          은퇴 뒤에는 인출 시뮬레이션과 같은 계산으로 55세 전후 같은 생활비를
          구합니다. 수익률은 실질 기준이며{' '}
          {effectiveBasis === 'portfolio'
            ? `우리 자산은 실제 연평균에서 물가 ${ASSUMED_INFLATION}%를 뺀 값입니다.`
            : 'S&P 500 장기 평균입니다.'}
        </div>
      </div>
    </div>
  )
}

export default RetirementTimingSection
