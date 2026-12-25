import { describe, expect, it } from 'vitest'

import {
  formatManwon,
  lockedPensionValue,
  planWithdrawal,
  withdrawalBase,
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
