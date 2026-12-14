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
 * 55세 전에는 손대지 않는 연금계좌(연금저축·IRP)의 평가액 합.
 * ISA는 해지해서 쓸 수 있으므로 넣지 않는다.
 */
export function lockedPensionValue(accounts: AccountBridgeResponse[]): number {
  return accounts
    .filter((a) => a.kind !== 'isa')
    .reduce((acc, a) => acc + Number(a.valuation), 0)
}

/** 월 생활비처럼 큰 단위로 읽는 금액. 만 원 단위로 반올림한다. */
export function formatManwon(n: number): string {
  const man = Math.round(n / 10_000)
  return `${man.toLocaleString('en-US')}만 원`
}
