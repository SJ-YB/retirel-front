import { describe, expect, it } from 'vitest'

import {
  formatManwon,
  firstRowMeeting,
  lockedPensionValue,
  planBridgePath,
  planRetirementTimeline,
  planWithdrawal,
  splitByDividends,
  toRealReturnPct,
  withdrawalBase,
  yearsUntilDepleted,
} from './withdrawal'
import type { AccountBridgeResponse } from '../../types/bridge'

describe('planWithdrawal', () => {
  it('배당을 인출액 안에서 먼저 쓰고 모자란 만큼만 판다', () => {
    // 12억 × 4% = 연 4,800만 원, 월 400만 원. 배당 연 1,200만 원 = 월 100만 원.
    const plan = planWithdrawal(1_200_000_000, 12_000_000, 4)
    expect(plan.monthly).toBe(4_000_000)
    expect(plan.fromDividends).toBe(1_000_000)
    expect(plan.fromSales).toBe(3_000_000)
    expect(plan.reinvested).toBe(0)
  })

  it('배당이 인출액보다 많으면 남는 배당은 재투자로 돌린다', () => {
    const plan = planWithdrawal(120_000_000, 6_000_000, 4)
    // 연 480만 원 인출, 배당 600만 원
    expect(plan.monthly).toBe(400_000)
    expect(plan.fromDividends).toBe(400_000)
    expect(plan.fromSales).toBe(0)
    expect(plan.reinvested).toBe(100_000)
  })

  it('기준 자산이 음수면 0으로 본다', () => {
    const plan = planWithdrawal(-5_000_000, 1_200_000, 4)
    expect(plan.base).toBe(0)
    expect(plan.monthly).toBe(0)
    expect(plan.reinvested).toBe(100_000)
  })
})

describe('withdrawalBase', () => {
  it('주식 + 예적금 − 대출이고 청약·보증금은 뺀다', () => {
    expect(
      withdrawalBase({
        date: '2026-12-14',
        stock_krw: '500000000',
        housing_subscription_krw: '20000000',
        savings_krw: '30000000',
        rental_deposit_krw: '300000000',
        loan_krw: '100000000',
        net_worth_krw: '750000000',
      }),
    ).toBe(430_000_000)
  })
})

describe('lockedPensionValue', () => {
  it('계좌별 55세 이후 연금 몫만 더한다', () => {
    const account = (
      kind: AccountBridgeResponse['kind'],
      valuation: string,
      pension: string,
    ): AccountBridgeResponse => ({
      bank: 'hantu',
      number: kind,
      nickname: null,
      owner: '최영범',
      kind,
      valuation,
      bridge: String(Number(valuation) - Number(pension)),
      pension,
      isa_gain: '0',
      isa_maturity_date: null,
      slices: [],
      warnings: [],
    })
    expect(
      lockedPensionValue([
        // 비과세 원금 400만 원은 55세 전에 쓴다.
        account('pension_savings', '10000000', '6000000'),
        account('irp', '5000000', '5000000'),
        account('isa', '20000000', '0'),
      ]),
    ).toBe(11_000_000)
  })
})

describe('formatManwon', () => {
  it('만 원 단위로 반올림한다', () => {
    expect(formatManwon(4_000_000)).toBe('400만 원')
    expect(formatManwon(3_125_000)).toBe('313만 원')
    expect(formatManwon(123_456_789_000)).toBe('12,345,679만 원')
  })
})

describe('planBridgePath', () => {
  it('인출률과 수익률이 같으면 전체 자산 × 인출률을 쓰고 자산이 줄지 않는다', () => {
    const plan = planBridgePath(900_000_000, 300_000_000, 18.5, 3, 3)
    expect(plan.monthly).toBeCloseTo(3_000_000, 0)
    expect(plan.limitedBy).toBe('total')
    expect(plan.wealthAtPension).toBeCloseTo(1_200_000_000, 0)
  })

  it('수익률보다 많이 꺼내면 연금 수령 때 자산이 줄어든 만큼 생활비도 줄인다', () => {
    const plan = planBridgePath(900_000_000, 300_000_000, 18.5, 4, 3)
    // 단순 계산(12억 × 4% = 월 400만 원)보다 작다.
    expect(Math.round(plan.monthly)).toBe(3_507_518)
    expect(plan.limitedBy).toBe('total')
    // 연금 수령 때 전체 자산 × 4%가 이 생활비와 같다.
    expect(plan.wealthAtPension * 0.04).toBeCloseTo(plan.annual, 0)
    expect(Math.round(plan.bridgeLeft)).toBe(533_921_066)
  })

  it('55세 전 자금이 적으면 그 자금이 바닥나는 속도가 생활비를 정한다', () => {
    const plan = planBridgePath(200_000_000, 1_000_000_000, 18.5, 4, 3)
    expect(plan.limitedBy).toBe('bridge')
    expect(Math.round(plan.monthly)).toBe(1_187_020)
    expect(Math.round(plan.totalCap / 12)).toBe(3_507_518)
    // 연금 수령 시점에 딱 바닥난다.
    expect(plan.bridgeLeft).toBeCloseTo(0, 0)
  })

  it('수익률 0%면 그냥 나눠 쓴다', () => {
    const plan = planBridgePath(900_000_000, 300_000_000, 18.5, 4, 0)
    expect(Math.round(plan.monthly)).toBe(2_298_851)
    expect(plan.bridgeCap).toBeCloseTo(900_000_000 / 18.5, 0)
  })

  it('해마다 한 점, 마지막 점은 연금 수령 시점이다', () => {
    const plan = planBridgePath(900_000_000, 300_000_000, 18.5, 4, 3)
    expect(plan.path).toHaveLength(20)
    expect(plan.path[0]).toEqual({
      year: 0,
      bridge: 900_000_000,
      pension: 300_000_000,
    })
    expect(plan.path[19].year).toBe(18.5)
    expect(plan.path[19].bridge).toBeCloseTo(plan.bridgeLeft, 0)
  })

  it('브릿지 구간이 없으면 전체 자산 × 인출률이다', () => {
    const plan = planBridgePath(900_000_000, 300_000_000, 0, 4, 3)
    expect(plan.monthly).toBeCloseTo(4_000_000, 0)
    expect(plan.limitedBy).toBe('total')
  })
})

describe('yearsUntilDepleted', () => {
  it('수익보다 많이 꺼내면 바닥나는 햇수를 준다', () => {
    expect(yearsUntilDepleted(200_000_000, 48_000_000, 3)).toBeCloseTo(
      4.5175,
      3,
    )
  })

  it('수익만으로 감당되면 null이다', () => {
    expect(yearsUntilDepleted(900_000_000, 27_000_000, 3)).toBeNull()
  })

  it('수익률 0%면 나눈 값이다', () => {
    expect(yearsUntilDepleted(100, 10, 0)).toBe(10)
  })
})

describe('splitByDividends', () => {
  it('배당을 먼저 쓰고 모자란 만큼 판다', () => {
    expect(splitByDividends(3_000_000, 12_000_000)).toEqual({
      fromDividends: 1_000_000,
      fromSales: 2_000_000,
      reinvested: 0,
    })
  })
})

describe('toRealReturnPct', () => {
  it('명목 수익률을 물가로 나눠 실질로 바꾼다', () => {
    expect(toRealReturnPct(0.219)).toBeCloseTo(18.35, 2)
    expect(toRealReturnPct(0.03, 3)).toBeCloseTo(0, 10)
  })
})

describe('planRetirementTimeline', () => {
  const base = {
    bridgeAssets: 900_000_000,
    pension: 300_000_000,
    yearsToPension: 18.5,
    monthlyInvest: 2_000_000,
    monthlyPension: 0,
    ratePct: 4,
    returnPct: 7,
  }

  it('지금 은퇴하면 인출 시뮬레이션과 같다', () => {
    const [now] = planRetirementTimeline(base)
    const direct = planBridgePath(900_000_000, 300_000_000, 18.5, 4, 7)
    expect(now.plan.monthly).toBeCloseTo(direct.monthly, 6)
  })

  it('미루는 동안 투자하고 불리며 브릿지 기간은 줄어든다', () => {
    const rows = planRetirementTimeline(base)
    expect(rows).toHaveLength(16)
    expect(rows[1].bridgeAssets).toBeCloseTo(900_000_000 * 1.07 + 24_000_000, 0)
    expect(rows[1].pension).toBeCloseTo(321_000_000, 0)
    expect(rows[1].yearsToPension).toBe(17.5)
    expect(Math.round(rows[5].plan.monthly)).toBe(8_166_041)
  })

  it('연금계좌 납입은 연금 몫에 더한다', () => {
    const rows = planRetirementTimeline({ ...base, monthlyPension: 500_000 })
    expect(rows[1].pension).toBeCloseTo(321_000_000 + 6_000_000, 0)
  })

  it('연금 수령 나이를 넘기면 브릿지 기간이 0이다', () => {
    const rows = planRetirementTimeline({
      ...base,
      yearsToPension: 2,
      maxDelay: 3,
    })
    expect(rows.map((r) => r.yearsToPension)).toEqual([2, 1, 0, 0])
    expect(rows[3].plan.limitedBy).toBe('total')
  })

  it('목표를 처음 넘는 행을 찾는다', () => {
    const rows = planRetirementTimeline(base)
    expect(firstRowMeeting(rows, 8_000_000)?.delay).toBe(5)
    expect(firstRowMeeting(rows, 1_000_000)?.delay).toBe(0)
    expect(firstRowMeeting(rows, 100_000_000)).toBeNull()
  })
})
