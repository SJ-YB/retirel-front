import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import WithdrawalSection from './WithdrawalSection'
import { apiClient } from '../../api'
import type { AccountBridgeResponse, BridgeResponse } from '../../types/bridge'
import type { MonthlyDividendResponse } from '../../types/dividend'
import type {
  AnnualizedReturnResponse,
  NetWorthSummaryResponse,
} from '../../types/networth'

vi.mock('../../api', () => ({
  apiClient: { get: vi.fn() },
}))

const mockedGet = vi.mocked(apiClient.get)

// 기준 자산 = 13억 + 1억 − 2억 = 12억(청약·보증금 제외)
const SUMMARY: NetWorthSummaryResponse = {
  date: '2026-12-12',
  stock_krw: '1300000000',
  housing_subscription_krw: '50000000',
  savings_krw: '100000000',
  rental_deposit_krw: '300000000',
  loan_krw: '200000000',
  net_worth_krw: '1550000000',
}

function account(
  kind: AccountBridgeResponse['kind'],
  valuation: string,
  pension: string,
): AccountBridgeResponse {
  return {
    bank: 'hantu',
    number: kind,
    nickname: null,
    owner: '최영범',
    kind,
    valuation,
    bridge: '0',
    pension,
    isa_gain: '0',
    isa_maturity_date: null,
    slices: [],
    warnings: [],
  }
}

// 연금 몫(연금저축 2.6억 중 과세 몫 2억 + IRP 1억)은 55세 전 기준에서 빠지고,
// 연금저축의 비과세 원금 6천만 원과 ISA는 남는다.
const BRIDGE: BridgeResponse = {
  as_of: '2026-12-14',
  available: '0',
  pension: '0',
  isa_gain: '0',
  birth_date: '1990-06-15',
  age: 36,
  pension_age: 55,
  pension_eligible_date: '2045-06-15',
  accounts: [
    account('pension_savings', '260000000', '200000000'),
    account('irp', '100000000', '100000000'),
    account('isa', '50000000', '0'),
  ],
  owners: [],
}

// 최근 12개월 세후 배당 월 100만 원(연 1,200만 원). 그 앞달은 합계에서 빠진다.
const MONTHS: MonthlyDividendResponse[] = Array.from({ length: 13 }, (_, i) => {
  const d = new Date(2025, 11 + i, 1)
  const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  const total = i === 0 ? '9000000' : '1000000'
  return {
    month,
    domestic: total,
    overseas: '0',
    overseas_usd: '0',
    estimated: '0',
    total,
  }
})

// 우리 자산 연평균 21.9%(명목) → 물가 3%를 빼면 실질 약 18.3%
const RETURN: AnnualizedReturnResponse = {
  start: '2020-10-15',
  end: '2026-12-24',
  years: 6.19,
  cumulative: 2.4075,
  annualized: 0.219,
}

function respond(
  bridge: BridgeResponse | Error = BRIDGE,
  months: MonthlyDividendResponse[] | Error = MONTHS,
  annualized: AnnualizedReturnResponse | null | Error = RETURN,
) {
  mockedGet.mockImplementation((url: string) => {
    const pick =
      url === '/v1/bridge'
        ? bridge
        : url === '/v1/net-worth/annualized-return'
          ? annualized
          : months
    return pick instanceof Error
      ? Promise.reject(pick)
      : Promise.resolve({ data: pick })
  })
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('WithdrawalSection', () => {
  it('연금 수령까지 연도별로 따져 55세 전후 같은 생활비를 보여준다', async () => {
    respond()

    render(<WithdrawalSection isMobile={false} summary={SUMMARY} />)

    // 55세 전 자금 9억, 연금 몫 3억, 18년 6개월, 인출률 4%, 기본은 미국 지수 실질 7%
    const path = await screen.findByTestId('withdrawal-path')
    expect(screen.getByTestId('withdrawal-path-monthly')).toHaveTextContent(
      '월 576만 원',
    )
    expect(
      await screen.findByText('배당 100만 원 + 매도 476만 원'),
    ).toBeInTheDocument()
    expect(path).toHaveTextContent('연금 수령까지 18년 6개월')
    expect(screen.getByTestId('withdrawal-path-limit')).toHaveTextContent(
      '55세 전 자금은 버팁니다. 연금 수령 때 680,213,924원이 남습니다.',
    )
    // 9억의 7%(6,300만 원)가 연 4,800만 원보다 커서 바닥나지 않는다.
    expect(
      screen.queryByTestId('withdrawal-path-depletion'),
    ).not.toBeInTheDocument()
    expect(screen.getByTestId('bridge-path-chart')).toBeInTheDocument()
    expect(screen.getByTestId('withdrawal-return-note')).toHaveTextContent(
      'S&P 500',
    )
    expect(screen.getByTestId('withdrawal-dividend-note')).toHaveTextContent(
      '12,000,000원',
    )
  })

  it('수익률 기준을 우리 자산으로 바꾸면 실제 연평균에서 물가를 뺀 값으로 계산한다', async () => {
    respond()

    render(<WithdrawalSection isMobile={false} summary={SUMMARY} />)
    await screen.findByTestId('withdrawal-path')

    await userEvent.click(await screen.findByText('우리 자산 18.3%'))

    // 실질 18.3%면 55세 이후 한도(월 1,583만 원)보다 55세 전 자금이 먼저 막힌다.
    expect(screen.getByTestId('withdrawal-path-monthly')).toHaveTextContent(
      '월 1,440만 원',
    )
    expect(screen.getByTestId('withdrawal-path-limit')).toHaveTextContent(
      '55세 전 자금이 병목입니다',
    )
    expect(screen.getByTestId('withdrawal-return-note')).toHaveTextContent(
      '2020.10부터 6.2년간 주식 자산의 연평균 수익률 21.9%',
    )
  })

  it('인출률을 바꾸면 다시 계산한다', async () => {
    respond()

    render(<WithdrawalSection isMobile={false} summary={SUMMARY} />)
    await screen.findByTestId('withdrawal-path')

    await userEvent.click(screen.getByText('3%'))
    expect(screen.getByTestId('withdrawal-path-monthly')).toHaveTextContent(
      '월 507만 원',
    )
  })

  it('우리 자산 수익률이 없으면 미국 지수만 고를 수 있다', async () => {
    respond(BRIDGE, MONTHS, null)

    render(<WithdrawalSection isMobile={false} summary={SUMMARY} />)

    expect(
      await screen.findByTestId('withdrawal-return-note'),
    ).toHaveTextContent('보유 기간이 1년 이상이어야')
    await userEvent.click(screen.getByText('우리 자산'))
    expect(screen.getByTestId('withdrawal-path-monthly')).toHaveTextContent(
      '월 576만 원',
    )
  })

  it('55세 전 자금이 적으면 병목과 바닥나는 시점을 알린다', async () => {
    respond({
      ...BRIDGE,
      accounts: [account('pension_savings', '1000000000', '1000000000')],
    })

    render(<WithdrawalSection isMobile={false} summary={SUMMARY} />)

    // 55세 전 자금 2억, 연금 몫 10억, 실질 7%
    const limit = await screen.findByTestId('withdrawal-path-limit')
    expect(screen.getByTestId('withdrawal-path-monthly')).toHaveTextContent(
      '월 163만 원',
    )
    expect(limit).toHaveTextContent(
      '55세 전 자금이 병목입니다. 55세 이후만 보면 월 576만 원까지',
    )
    expect(screen.getByTestId('withdrawal-path-depletion')).toHaveTextContent(
      '월 400만 원씩 쓰면 55세 전 자금이 5년 1개월 뒤 바닥납니다',
    )
  })

  it('배당이 생활비보다 많으면 남는 배당을 재투자로 보여준다', async () => {
    respond(
      BRIDGE,
      MONTHS.map((m) => ({ ...m, domestic: '7000000', total: '7000000' })),
    )

    render(<WithdrawalSection isMobile summary={SUMMARY} />)

    const path = await screen.findByTestId('withdrawal-path')
    expect(
      await screen.findByText('쓰고 남는 배당 월 124만 원은 재투자'),
    ).toBeInTheDocument()
    expect(path).toHaveTextContent('매도 0만 원')
  })

  it('연금계좌를 불러오지 못하면 나누지 않고 한 칸으로 보여준다', async () => {
    respond(new Error('x'), new Error('x'))

    render(<WithdrawalSection isMobile={false} summary={SUMMARY} />)

    expect(
      await screen.findByText(/55세 전후를 나누지 않았습니다/),
    ).toBeInTheDocument()
    expect(screen.getByTestId('withdrawal-all-monthly')).toHaveTextContent(
      '월 400만 원',
    )
    expect(screen.getByTestId('withdrawal-dividend-note')).toHaveTextContent(
      '전액 매도로 계산했습니다',
    )
    expect(screen.queryByTestId('withdrawal-path')).not.toBeInTheDocument()
  })

  it('연금 수령 나이가 지났으면 나누지 않는다', async () => {
    respond({ ...BRIDGE, pension_eligible_date: '2026-01-01' })

    render(<WithdrawalSection isMobile={false} summary={SUMMARY} />)

    expect(await screen.findByText('연금계좌 포함')).toBeInTheDocument()
    expect(screen.getByTestId('withdrawal-all')).toBeInTheDocument()
  })

  it('생년월일이 없으면 나누지 않고 입력을 안내한다', async () => {
    respond({
      ...BRIDGE,
      birth_date: null,
      age: null,
      pension_eligible_date: null,
    })

    render(<WithdrawalSection isMobile={false} summary={SUMMARY} />)

    expect(
      await screen.findByText(
        '생년월일을 입력하면 55세 전후를 나눠 계산합니다',
      ),
    ).toBeInTheDocument()
    expect(screen.getByTestId('withdrawal-all-monthly')).toHaveTextContent(
      '월 400만 원',
    )
  })

  it('순자산이 없으면 계산하지 않는다', () => {
    respond()
    render(<WithdrawalSection isMobile={false} summary={null} />)
    expect(
      screen.getByText('순자산을 불러오면 계산합니다.'),
    ).toBeInTheDocument()
  })
})
