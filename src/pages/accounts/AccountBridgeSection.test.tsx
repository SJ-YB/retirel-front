import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import AccountBridgeSection from './AccountBridgeSection'
import { apiClient } from '../../api'
import type { BridgeResponse } from '../../types/bridge'

vi.mock('../../api', () => ({
  apiClient: { get: vi.fn(), put: vi.fn() },
}))

const { showToast } = vi.hoisted(() => ({ showToast: vi.fn() }))
vi.mock('../../stores', () => ({
  useUiStore: () => ({ showToast }),
}))

// 공제 내역 모달은 자체 테스트가 있으므로 누구의 것이 열렸는지만 확인한다.
vi.mock('../dashboard/PensionDeductionModal', () => ({
  default: ({ owner }: { owner: string | null }) =>
    owner ? <div>deduction-modal:{owner}</div> : null,
}))

const mockedGet = vi.mocked(apiClient.get)

const BRIDGE: BridgeResponse = {
  as_of: '2026-12-02',
  available: '4000000',
  pension: '7000000',
  isa_gain: '0',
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
      bridge: '4000000',
      pension: '6000000',
      isa_gain: '0',
      isa_maturity_date: null,
      slices: [
        {
          kind: 'non_deducted_principal',
          gross: '4000000',
          tax: '0',
          net: '4000000',
          use: 'bridge',
        },
        {
          kind: 'deducted_and_gain',
          gross: '6000000',
          tax: '990000',
          net: '5010000',
          use: 'pension',
        },
      ],
      warnings: [],
    },
    {
      bank: 'hantu',
      number: '333',
      nickname: null,
      owner: '김시진',
      kind: 'irp',
      valuation: '1000000',
      bridge: '0',
      pension: '1000000',
      isa_gain: '0',
      isa_maturity_date: null,
      slices: [],
      warnings: ['profile_missing'],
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
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('AccountBridgeSection', () => {
  it('이 계좌의 브릿지 몫, 연금 몫, 소유자 비과세 원금을 보여준다', async () => {
    mockedGet.mockResolvedValue({ data: BRIDGE })

    render(<AccountBridgeSection bank="hantu" number="111" />)

    expect(
      await screen.findByTestId('account-bridge-amount'),
    ).toHaveTextContent('4,000,000원')
    expect(mockedGet).toHaveBeenCalledWith('/v1/bridge')
    expect(screen.getByText(/55세 이후 연금 6,000,000원/)).toBeInTheDocument()
    expect(
      screen.getByText('세액공제 안 받은 납입금 · 브릿지'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('세액공제분 + 운용수익 · 55세 이후 연금'),
    ).toBeInTheDocument()
    // 연금 몫에는 지금 꺼낼 때의 세금을 보여주지 않는다.
    expect(screen.queryByText(/990,000/)).not.toBeInTheDocument()
    const owner = screen.getByTestId('account-bridge-owner')
    expect(owner).toHaveTextContent('최영범의 비과세 원금')
    expect(owner).toHaveTextContent('4,000,000원')
    expect(owner).not.toHaveTextContent('김시진')
  })

  it('IRP는 전액 연금으로 보고 경고를 알리며 공제 입력을 연다', async () => {
    mockedGet.mockResolvedValue({ data: BRIDGE })

    render(<AccountBridgeSection bank="hantu" number="333" />)

    expect(
      await screen.findByText(/전액 55세 이후 연금으로 봅니다/),
    ).toBeInTheDocument()
    expect(screen.getByTestId('account-bridge-amount')).toHaveTextContent('0원')
    expect(screen.getByText(/납입 내역 미입력/)).toBeInTheDocument()
    await userEvent.click(
      screen.getByRole('button', { name: '공제 내역 입력' }),
    )
    expect(screen.getByText('deduction-modal:김시진')).toBeInTheDocument()
  })

  it('응답에 이 계좌가 없으면 대상이 아니라고 안내한다', async () => {
    mockedGet.mockResolvedValue({ data: BRIDGE })
    render(<AccountBridgeSection bank="hantu" number="999" />)
    expect(
      await screen.findByText(/브릿지 계산 대상이 아닙니다/),
    ).toBeInTheDocument()
  })

  it('refreshKey가 바뀌면 다시 불러온다', async () => {
    mockedGet.mockResolvedValue({ data: BRIDGE })
    const { rerender } = render(
      <AccountBridgeSection bank="hantu" number="111" refreshKey={0} />,
    )
    await screen.findByTestId('account-bridge-amount')
    rerender(<AccountBridgeSection bank="hantu" number="111" refreshKey={1} />)
    await waitFor(() => expect(mockedGet).toHaveBeenCalledTimes(2))
  })
})
