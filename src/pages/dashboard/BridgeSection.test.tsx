import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import BridgeSection from './BridgeSection'
import { apiClient } from '../../api'
import type { BridgeResponse } from '../../types/bridge'

vi.mock('../../api', () => ({
  apiClient: { get: vi.fn(), patch: vi.fn() },
}))

const { showToast } = vi.hoisted(() => ({ showToast: vi.fn() }))
vi.mock('../../stores', () => ({
  useUiStore: () => ({ showToast }),
}))

const mockedGet = vi.mocked(apiClient.get)
const mockedPatch = vi.mocked(apiClient.patch)

function bridge(overrides: Partial<BridgeResponse> = {}): BridgeResponse {
  return {
    as_of: '2026-12-02',
    available_net: '15010000',
    available_gross: '16000000',
    available_tax: '990000',
    termination_only_net: '835000',
    birth_date: '1990-06-15',
    age: 36,
    pension_age: 55,
    pension_eligible_date: '2045-06-15',
    accounts: [
      {
        bank: 'hantu',
        number: '111',
        nickname: '연금저축',
        owner: '최영범',
        kind: 'pension_savings',
        valuation: '10000000',
        gross: '10000000',
        tax: '990000',
        net: '9010000',
        available_now: true,
        isa_maturity_date: null,
        slices: [
          {
            kind: 'non_deducted_principal',
            gross: '4000000',
            tax: '0',
            net: '4000000',
          },
          {
            kind: 'deducted_and_gain',
            gross: '6000000',
            tax: '990000',
            net: '5010000',
          },
        ],
        warnings: [],
      },
      {
        bank: 'hantu',
        number: '333',
        nickname: null,
        owner: '최영범',
        kind: 'irp',
        valuation: '1000000',
        gross: '1000000',
        tax: '165000',
        net: '835000',
        available_now: false,
        isa_maturity_date: null,
        slices: [],
        warnings: ['profile_missing', 'termination_required'],
      },
    ],
    owners: [
      {
        owner: '최영범',
        total_contributed: '20000000',
        total_deducted: '16000000',
        prior_withdrawals: '0',
        pool: '4000000',
        allocated: '4000000',
        deductions_entered: true,
      },
      {
        owner: '김시진',
        total_contributed: '0',
        total_deducted: '0',
        prior_withdrawals: '0',
        pool: '0',
        allocated: '0',
        deductions_entered: false,
      },
    ],
    ...overrides,
  }
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('BridgeSection', () => {
  it('세후 가용액, 남은 기간, 계좌별 내역을 보여준다', async () => {
    mockedGet.mockResolvedValue({ data: bridge() })

    render(<BridgeSection isMobile={false} />)

    expect(await screen.findByTestId('bridge-available')).toHaveTextContent(
      '15,010,000원',
    )
    expect(mockedGet).toHaveBeenCalledWith('/v1/bridge')
    expect(screen.getByTestId('bridge-remaining')).toHaveTextContent(
      '18년 6개월 남음',
    )
    expect(screen.getByTestId('bridge-termination')).toHaveTextContent(
      '835,000원',
    )
    const pension = screen.getByTestId('bridge-account-111')
    expect(
      within(pension).getByText('세액공제분 + 운용수익 · 16.5%'),
    ).toBeInTheDocument()
    expect(screen.getByTestId('bridge-owner-최영범')).toHaveTextContent(
      '비과세 원금 4,000,000원',
    )
    expect(
      within(screen.getByTestId('bridge-owner-김시진')).getByRole('button', {
        name: '공제 내역 입력',
      }),
    ).toBeInTheDocument()
    const irp = screen.getByTestId('bridge-account-333')
    expect(
      within(irp).getByText(/해지해야 꺼낼 수 있습니다/),
    ).toBeInTheDocument()
  })

  it('생년월일이 없으면 입력받고 저장 후 다시 읽는다', async () => {
    mockedGet.mockResolvedValueOnce({
      data: bridge({
        birth_date: null,
        age: null,
        pension_eligible_date: null,
      }),
    })
    mockedGet.mockResolvedValueOnce({ data: bridge() })
    mockedPatch.mockResolvedValue({ data: {} })

    render(<BridgeSection isMobile={false} />)

    const input = await screen.findByLabelText('생년월일')
    await userEvent.type(input, '1990-06-15')
    await userEvent.click(screen.getByRole('button', { name: '저장' }))

    expect(mockedPatch).toHaveBeenCalledWith('/v1/users/me', {
      birth_date: '1990-06-15',
    })
    await waitFor(() => expect(mockedGet).toHaveBeenCalledTimes(2))
    expect(await screen.findByTestId('bridge-remaining')).toBeInTheDocument()
  })

  it('불러오지 못하면 안내한다', async () => {
    mockedGet.mockRejectedValue(new Error('x'))
    render(<BridgeSection isMobile={false} />)
    expect(
      await screen.findByText('브릿지 가용 자금을 불러오지 못했습니다'),
    ).toBeInTheDocument()
  })
})
