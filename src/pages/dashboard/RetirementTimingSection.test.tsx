import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import RetirementTimingSection from './RetirementTimingSection'
import { apiClient } from '../../api'
import type { AccountBridgeResponse, BridgeResponse } from '../../types/bridge'
import type {
  AnnualizedReturnResponse,
  NetWorthSummaryResponse,
} from '../../types/networth'

vi.mock('../../api', () => ({
  apiClient: { get: vi.fn() },
}))

const mockedGet = vi.mocked(apiClient.get)

// 기준 자산 = 13억 + 1억 − 2억 = 12억
const SUMMARY: NetWorthSummaryResponse = {
  date: '2026-12-12',
  stock_krw: '1300000000',
  housing_subscription_krw: '50000000',
  savings_krw: '100000000',
  rental_deposit_krw: '300000000',
  loan_krw: '200000000',
  net_worth_krw: '1550000000',
}

function account(pension: string): AccountBridgeResponse {
  return {
    bank: 'hantu',
    number: pension,
    nickname: null,
    owner: '최영범',
    kind: 'pension_savings',
    valuation: pension,
    bridge: '0',
    pension,
    isa_gain: '0',
    isa_maturity_date: null,
    slices: [],
    warnings: [],
  }
}

// 연금 몫 3억 → 55세 전 자금 9억. 만 36세, 연금 수령까지 18년 6개월.
const BRIDGE: BridgeResponse = {
  as_of: '2026-12-14',
  available: '0',
  pension: '300000000',
  isa_gain: '0',
  birth_date: '1990-06-15',
  age: 36,
  pension_age: 55,
  pension_eligible_date: '2045-06-15',
  accounts: [account('300000000')],
  owners: [],
}

const RETURN: AnnualizedReturnResponse = {
  start: '2020-10-15',
  end: '2026-12-24',
  years: 6.19,
  cumulative: 2.4075,
  annualized: 0.219,
}

function respond(bridge: BridgeResponse = BRIDGE) {
  mockedGet.mockImplementation((url: string) =>
    Promise.resolve({
      data: url === '/v1/bridge' ? bridge : RETURN,
    }),
  )
}

// 테스트 환경의 localStorage가 온전하지 않을 수 있어 메모리 구현으로 바꿔 끼운다.
function memoryStorage(): Storage {
  const items = new Map<string, string>()
  return {
    get length() {
      return items.size
    },
    clear: () => items.clear(),
    getItem: (key) => items.get(key) ?? null,
    key: (index) => Array.from(items.keys())[index] ?? null,
    removeItem: (key) => void items.delete(key),
    setItem: (key, value) => void items.set(key, String(value)),
  }
}

beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage())
  // 리밸런싱 카드에 적어 둔 월 적립액을 일반 계좌 투자액 기본값으로 쓴다.
  localStorage.setItem('retirel.allocation.monthlyContribution', '2000000')
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('RetirementTimingSection', () => {
  it('은퇴를 미룰 때마다 늘어나는 월 생활비를 표로 보여준다', async () => {
    respond()

    render(<RetirementTimingSection isMobile={false} summary={SUMMARY} />)

    // 월 200만 원 투자, 미국 지수 실질 7%, 인출률 4%
    const now = await screen.findByTestId('retirement-row-0')
    expect(now).toHaveTextContent('지금')
    expect(now).toHaveTextContent('만 36세')
    expect(now).toHaveTextContent('월 576만 원')
    expect(screen.getByTestId('retirement-row-5')).toHaveTextContent(
      '월 817만 원',
    )
    expect(screen.getByTestId('retirement-row-15')).toBeInTheDocument()
    expect(screen.getByLabelText('월 투자액 · 일반')).toHaveValue('2,000,000')
  })

  it('목표 생활비를 넣으면 처음 넘는 은퇴 시점을 알려주고 강조한다', async () => {
    respond()
    render(<RetirementTimingSection isMobile={false} summary={SUMMARY} />)
    await screen.findByTestId('retirement-row-0')

    await userEvent.type(screen.getByLabelText('목표 월 생활비'), '8000000')

    expect(screen.getByTestId('retirement-goal')).toHaveTextContent(
      '월 800만 원을 쓰려면 5년 더 일하고 만 41세에 은퇴하면 됩니다.',
    )
    expect(localStorage.getItem('retirel.retirement.targetMonthly')).toBe(
      '8000000',
    )
  })

  it('목표가 15년 안에 안 되면 어렵다고 알린다', async () => {
    respond()
    render(<RetirementTimingSection isMobile={false} summary={SUMMARY} />)
    await screen.findByTestId('retirement-row-0')

    await userEvent.type(screen.getByLabelText('목표 월 생활비'), '100000000')

    expect(screen.getByTestId('retirement-goal')).toHaveTextContent(
      '15년 안에는 어렵습니다',
    )
  })

  it('수익률 기준을 우리 자산으로 바꿀 수 있다', async () => {
    respond()
    render(<RetirementTimingSection isMobile={false} summary={SUMMARY} />)
    await screen.findByTestId('retirement-row-0')

    await userEvent.click(await screen.findByText('우리 자산 18.3%'))

    expect(
      within(screen.getByTestId('retirement-row-0')).getByText('55세 전 자금'),
    ).toBeInTheDocument()
  })

  it('생년월일이 없으면 입력을 안내한다', async () => {
    respond({
      ...BRIDGE,
      birth_date: null,
      age: null,
      pension_eligible_date: null,
    })
    render(<RetirementTimingSection isMobile={false} summary={SUMMARY} />)
    expect(
      await screen.findByText(/생년월일을 입력하면 계산합니다/),
    ).toBeInTheDocument()
  })
})
