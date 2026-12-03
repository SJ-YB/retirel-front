import { describe, expect, it } from 'vitest'

import {
  apiIdentity,
  fromApiAccount,
  fromApiAccountSummary,
  toApiAccountType,
} from './account'
import type {
  AccountApiResponse,
  AccountSummaryApiResponse,
} from '../types/account'

function apiAccount(
  overrides: Partial<AccountApiResponse> = {},
): AccountApiResponse {
  return {
    number: '123-456',
    owner: '남편',
    bank: 'hantu',
    nickname: '메인',
    type: 'brokerage',
    ...overrides,
  }
}

describe('fromApiAccount', () => {
  it('증권 계좌를 위탁으로 표기한다', () => {
    expect(fromApiAccount(apiAccount({ type: 'brokerage' })).type).toBe('위탁')
  })

  it('주택청약 계좌를 주택청약으로 표기한다', () => {
    expect(
      fromApiAccount(apiAccount({ type: 'housing_subscription' })).type,
    ).toBe('주택청약')
  })

  it('알 수 없는 유형은 증권 계좌로 취급한다', () => {
    const api = apiAccount({
      type: 'unknown' as unknown as AccountApiResponse['type'],
    })
    expect(fromApiAccount(api).type).toBe('위탁')
  })

  it('우리은행 계좌의 금융사를 표기한다', () => {
    expect(fromApiAccount(apiAccount({ bank: 'woori' })).bank).toBe('우리은행')
  })

  it('하이픈이 든 계좌번호로도 bank/number를 복원한다', () => {
    const account = fromApiAccount(apiAccount({ number: '12-34-56' }))
    expect(apiIdentity(account)).toEqual({ bank: 'hantu', number: '12-34-56' })
  })
})

describe('fromApiAccount 고정값', () => {
  it('잔액·통화·비중 같은 고정값을 채우지 않는다', () => {
    const account = fromApiAccount(apiAccount()) as unknown as Record<
      string,
      unknown
    >
    for (const key of [
      'balance',
      'currency',
      'positions',
      'ytd',
      'stocksPct',
      'cashPct',
      'txCount',
    ]) {
      expect(account).not.toHaveProperty(key)
    }
  })
})

function apiSummary(
  overrides: Partial<AccountSummaryApiResponse> = {},
): AccountSummaryApiResponse {
  return {
    number: '123-456',
    owner: '남편',
    bank: 'hantu',
    nickname: '메인',
    type: 'brokerage',
    balance_kind: 'valuation',
    balance_krw: '1000000',
    has_valuation: true,
    valuation_date: '2026-12-02',
    krw_assets: '750000',
    usd_assets: '180',
    net_worth_krw: '1000000',
    held_stocks: 2,
    transactions: 10,
    cost_basis: '900000',
    unrealized_gain: '100000',
    unpriced_tickers: [],
    unconverted_transactions: 0,
    ...overrides,
  }
}

describe('fromApiAccountSummary', () => {
  it('국내/해외 비중을 원화 환산 합 기준으로 나눈다', () => {
    const s = fromApiAccountSummary(apiSummary())
    expect(s.domesticPct).toBeCloseTo(75)
    expect(s.overseasPct).toBeCloseTo(25)
  })

  it('평가손익률 = 평가손익 / 매수원가', () => {
    expect(fromApiAccountSummary(apiSummary()).gainPct).toBeCloseTo(11.111, 2)
  })

  it('모르는 값은 0이 아니라 null로 둔다', () => {
    const s = fromApiAccountSummary(
      apiSummary({
        balance_krw: null,
        krw_assets: null,
        usd_assets: null,
        net_worth_krw: null,
        unrealized_gain: null,
      }),
    )
    expect(s.balanceKrw).toBeNull()
    expect(s.domesticPct).toBeNull()
    expect(s.overseasPct).toBeNull()
    expect(s.gainPct).toBeNull()
  })
})

describe('toApiAccountType', () => {
  it('화면 표기를 백엔드 코드로 되돌린다', () => {
    expect(toApiAccountType('위탁')).toBe('brokerage')
    expect(toApiAccountType('주택청약')).toBe('housing_subscription')
  })

  it('백엔드 코드가 없는 표기는 증권 계좌로 취급한다', () => {
    expect(toApiAccountType('정기예금')).toBe('brokerage')
  })
})
