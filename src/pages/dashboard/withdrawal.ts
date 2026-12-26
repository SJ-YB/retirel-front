import type { AccountBridgeResponse } from '../../types/bridge'
import type { NetWorthSummaryResponse } from '../../types/networth'

/** 고를 수 있는 연 인출률(%). 기본은 4%다. */
export const WITHDRAWAL_RATES = [3, 3.5, 4, 4.5, 5] as const
export const DEFAULT_WITHDRAWAL_RATE = 4

export interface WithdrawalPlan {
  // 인출 기준 자산(원). 음수면 0으로 보고 계산한다.
  base: number
  // 한 달 생활비 = 기준 자산 × 인출률 ÷ 12
  monthly: number
  // 그중 배당으로 충당하는 몫(월)
  fromDividends: number
  // 그중 주식을 팔아 마련하는 몫(월)
  fromSales: number
  // 인출액을 넘는 배당(월). 쓰지 않고 다시 투자한다.
  reinvested: number
}

/**
 * 인출률 규칙의 한 달 생활비. 배당은 인출액에 더하지 않고 그 안에서 먼저 쓴다.
 * 인출률 연구가 배당을 포함한 총수익으로 계산했기 때문이다. 모자라는 만큼만
 * 팔고, 배당이 더 많으면 남는 배당은 다시 투자한다.
 */
export function planWithdrawal(
  base: number,
  annualDividends: number,
  ratePct: number,
): WithdrawalPlan {
  const usable = Math.max(base, 0)
  const annual = (usable * ratePct) / 100
  const dividends = Math.max(annualDividends, 0)
  const fromDividends = Math.min(dividends, annual)
  return {
    base: usable,
    monthly: annual / 12,
    fromDividends: fromDividends / 12,
    fromSales: (annual - fromDividends) / 12,
    reinvested: (dividends - fromDividends) / 12,
  }
}

/**
 * 인출 기준 자산 = 주식 평가액 + 예적금 − 대출 잔액.
 * 주택청약과 임대 보증금은 생활비로 꺼내 쓸 돈이 아니어서 뺀다.
 */
export function withdrawalBase(summary: NetWorthSummaryResponse): number {
  return (
    Number(summary.stock_krw) +
    Number(summary.savings_krw) -
    Number(summary.loan_krw)
  )
}

/**
 * 55세 전에는 손대지 않고 연금으로 받을 몫의 합(세전). 꺼낼 때 세금을 내야 하는
 * 연금저축 몫과 IRP 전액이다. 연금저축의 비과세 원금은 55세 전에 쓰고, ISA는
 * 해지해서 쓸 수 있으므로 넣지 않는다.
 */
export function lockedPensionValue(accounts: AccountBridgeResponse[]): number {
  return accounts.reduce((acc, a) => acc + Number(a.pension), 0)
}

/**
 * 시뮬레이션에 쓰는 수익률 기준. portfolio: 우리 자산의 실제 연평균 수익률,
 * index: 미국 주가지수(S&P 500, 배당 재투자)의 장기 연평균.
 */
export type ReturnBasis = 'portfolio' | 'index'
export const DEFAULT_RETURN_BASIS: ReturnBasis = 'index'

// S&P 500의 장기(1926년 이후) 연평균 실질 총수익률. 명목 약 10%에서 물가를 뺀 값.
export const US_INDEX_REAL_RETURN = 7

// 우리 자산의 명목 수익률을 실질로 바꿀 때 쓰는 연 물가 상승률(%). 한국 소비자물가
// 2021~2025년 평균에 가깝게 잡는다.
export const ASSUMED_INFLATION = 3

/** 명목 연평균 수익률(0.2 = 20%)을 실질 수익률(%)로 바꾼다. */
export function toRealReturnPct(
  nominal: number,
  inflationPct: number = ASSUMED_INFLATION,
): number {
  return ((1 + nominal) / (1 + inflationPct / 100) - 1) * 100
}

export interface BridgePathPoint {
  // 지금부터 지난 햇수(0 = 지금, 마지막 점 = 연금 수령 시점)
  year: number
  // 그 시점의 55세 전 자금 잔액(원)
  bridge: number
  // 그 시점의 연금 몫(원). 손대지 않고 불어나기만 한다.
  pension: number
}

export interface BridgePathPlan {
  // 55세 전후로 똑같이 쓸 수 있는 연 생활비
  annual: number
  monthly: number
  // 생활비를 막는 조건. bridge: 55세 전 자금이 먼저 바닥난다,
  // total: 55세 이후 전체 자산의 인출률 한도
  limitedBy: 'bridge' | 'total'
  // 55세 전 자금만으로 연금 수령 시점까지 버틸 수 있는 연 생활비 상한
  bridgeCap: number
  // 55세 이후 인출률 규칙을 지킬 수 있는 연 생활비 상한
  totalCap: number
  // 연금 수령 시점의 55세 전 자금 잔액과 전체 자산
  bridgeLeft: number
  wealthAtPension: number
  path: BridgePathPoint[]
}

// r 수익률로 t년 굴린 배수와, 매년 1원씩 꺼냈을 때 그 인출이 t년 뒤 가치로 쌓인 값.
function growth(r: number, t: number): { g: number; f: number } {
  const g = (1 + r) ** t
  return { g, f: r === 0 ? t : (g - 1) / r }
}

/**
 * 연금 수령 전(브릿지 구간)을 연도별로 따져 평생 같은 생활비를 구한다.
 *
 * 55세 전에는 bridgeAssets(연금 몫을 뺀 자산)에서만 꺼내 쓰고, 연금 몫(pension)은
 * 손대지 않고 실질 수익률로 불어난다. 생활비 S는 두 조건을 모두 지켜야 한다.
 * 1. 55세 전 자금이 years년 동안 바닥나지 않는다:
 *    S ≤ A·r ÷ (1 − (1+r)^−T)
 * 2. 연금 수령 시점 전체 자산 W(S) = A·G − S·F + L·G에 인출률 w를 곱한 값이 S 이상:
 *    S ≤ w·(A+L)·G ÷ (1 + w·F)   (G = (1+r)^T, F = (G−1)/r)
 * 수익률은 매년 같다고 보는 단순 계산이며, 인출은 해마다 한 번으로 본다.
 */
export function planBridgePath(
  bridgeAssets: number,
  pension: number,
  years: number,
  ratePct: number,
  returnPct: number,
): BridgePathPlan {
  const a = Math.max(bridgeAssets, 0)
  const l = Math.max(pension, 0)
  const t = Math.max(years, 0)
  const w = ratePct / 100
  const r = returnPct / 100
  const { g, f } = growth(r, t)

  // T가 0이면 브릿지 구간이 없으므로 1번 조건은 걸리지 않는다.
  const bridgeCap = t === 0 ? Infinity : (a * g) / f
  const totalCap = (w * (a + l) * g) / (1 + w * f)
  const limitedBy = bridgeCap < totalCap ? 'bridge' : 'total'
  const annual = Math.max(Math.min(bridgeCap, totalCap), 0)

  const path: BridgePathPoint[] = []
  const last = Math.ceil(t)
  for (let i = 0; i <= last; i++) {
    const y = Math.min(i, t)
    const at = growth(r, y)
    path.push({
      year: y,
      bridge: Math.max(a * at.g - annual * at.f, 0),
      pension: l * at.g,
    })
  }
  const end = path[path.length - 1]
  return {
    annual,
    monthly: annual / 12,
    limitedBy,
    bridgeCap,
    totalCap,
    bridgeLeft: end.bridge,
    wealthAtPension: end.bridge + end.pension,
    path,
  }
}

/**
 * 연 spending씩 꺼내 쓸 때 bridgeAssets가 바닥나기까지 걸리는 햇수.
 * 수익만으로 감당되면(바닥나지 않으면) null.
 */
export function yearsUntilDepleted(
  bridgeAssets: number,
  spending: number,
  returnPct: number,
): number | null {
  const a = Math.max(bridgeAssets, 0)
  const r = returnPct / 100
  if (spending <= 0) return null
  if (r === 0) return a / spending
  if (spending <= a * r) return null
  return Math.log(spending / (spending - a * r)) / Math.log(1 + r)
}

/** 월 생활비 중 배당으로 충당하는 몫과 매도 몫, 남는 배당(재투자). */
export function splitByDividends(
  monthly: number,
  annualDividends: number,
): { fromDividends: number; fromSales: number; reinvested: number } {
  const dividends = Math.max(annualDividends, 0) / 12
  const fromDividends = Math.min(dividends, monthly)
  return {
    fromDividends,
    fromSales: monthly - fromDividends,
    reinvested: dividends - fromDividends,
  }
}

/** 월 생활비처럼 큰 단위로 읽는 금액. 만 원 단위로 반올림한다. */
export function formatManwon(n: number): string {
  const man = Math.round(n / 10_000)
  return `${man.toLocaleString('en-US')}만 원`
}

export interface RetirementRow {
  // 지금부터 은퇴까지 더 일하는 햇수(0 = 지금 은퇴)
  delay: number
  // 은퇴 시점의 55세 전 자금과 연금 몫
  bridgeAssets: number
  pension: number
  // 은퇴 시점부터 연금 수령까지 남은 햇수(이미 지났으면 0)
  yearsToPension: number
  plan: BridgePathPlan
}

/**
 * 은퇴를 0~maxDelay년 미룰 때마다의 생활비.
 *
 * 은퇴 전에는 꺼내 쓰지 않고 매달 투자하며(해마다 12개월치를 한 번에 넣는 것으로
 * 근사) 실질 수익률로 불린다. 일반 계좌 투자는 55세 전 자금에, 연금계좌 납입은
 * 연금 몫에 더한다. 은퇴 시점의 자산으로 planBridgePath를 그대로 쓴다. 투자액은
 * 물가만큼 늘려 간다고(실질 기준 일정) 본다.
 */
export function planRetirementTimeline({
  bridgeAssets,
  pension,
  yearsToPension,
  monthlyInvest,
  monthlyPension,
  ratePct,
  returnPct,
  maxDelay = 15,
}: {
  bridgeAssets: number
  pension: number
  yearsToPension: number
  monthlyInvest: number
  monthlyPension: number
  ratePct: number
  returnPct: number
  maxDelay?: number
}): RetirementRow[] {
  const r = returnPct / 100
  const a = Math.max(bridgeAssets, 0)
  const l = Math.max(pension, 0)
  const invest = Math.max(monthlyInvest, 0) * 12
  const pensionIn = Math.max(monthlyPension, 0) * 12
  const rows: RetirementRow[] = []
  for (let n = 0; n <= maxDelay; n++) {
    const { g, f } = growth(r, n)
    const bridgeAt = a * g + invest * f
    const pensionAt = l * g + pensionIn * f
    const left = Math.max(yearsToPension - n, 0)
    rows.push({
      delay: n,
      bridgeAssets: bridgeAt,
      pension: pensionAt,
      yearsToPension: left,
      plan: planBridgePath(bridgeAt, pensionAt, left, ratePct, returnPct),
    })
  }
  return rows
}

/** 월 생활비가 처음으로 target 이상이 되는 행. 없으면 null. */
export function firstRowMeeting(
  rows: RetirementRow[],
  targetMonthly: number,
): RetirementRow | null {
  return rows.find((row) => row.plan.monthly >= targetMonthly) ?? null
}
