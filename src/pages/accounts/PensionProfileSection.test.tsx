import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import PensionProfileSection from './PensionProfileSection'
import { apiClient } from '../../api'
import type { PensionProfileResponse } from '../../types/bridge'

vi.mock('../../api', () => ({
  apiClient: { get: vi.fn(), put: vi.fn() },
}))

const { showToast } = vi.hoisted(() => ({ showToast: vi.fn() }))
vi.mock('../../stores', () => ({
  useUiStore: () => ({ showToast }),
}))

const mockedGet = vi.mocked(apiClient.get)
const mockedPut = vi.mocked(apiClient.put)
const URL = '/v1/accounts/hantu/111/pension-profile'

const PROFILE: PensionProfileResponse = {
  contributions: [{ year: 2025, contributed: '9000000', deducted: '6000000' }],
  prior_withdrawals: '0',
  deferred_retirement_income: '0',
  deferred_retirement_tax: '0',
  non_deducted_principal: '3000000',
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('PensionProfileSection', () => {
  it('저장된 납입 내역과 비과세 원금을 보여준다', async () => {
    mockedGet.mockResolvedValue({ data: PROFILE })
    render(<PensionProfileSection bank="hantu" number="111" />)

    expect(await screen.findByTestId('pension-non-deducted')).toHaveTextContent(
      '₩ 3,000,000',
    )
    expect(mockedGet).toHaveBeenCalledWith(URL)
    expect(screen.getByLabelText('2025 납입액')).toHaveValue('9,000,000')
  })

  it('수정한 내역을 통째로 저장한다', async () => {
    mockedGet.mockResolvedValue({ data: PROFILE })
    mockedPut.mockResolvedValue({
      data: { ...PROFILE, prior_withdrawals: '1000000' },
    })
    render(<PensionProfileSection bank="hantu" number="111" />)
    await screen.findByLabelText('2025 납입액')

    await userEvent.type(screen.getByLabelText('과거 인출액'), '1000000')
    await userEvent.click(
      screen.getByRole('button', { name: '과세 정보 저장' }),
    )

    await waitFor(() =>
      expect(mockedPut).toHaveBeenCalledWith(URL, {
        contributions: [
          { year: 2025, contributed: '9000000', deducted: '6000000' },
        ],
        prior_withdrawals: '1000000',
        deferred_retirement_income: '0',
        deferred_retirement_tax: '0',
      }),
    )
  })

  it('세액공제가 납입액보다 크면 저장을 막는다', async () => {
    mockedGet.mockResolvedValue({ data: PROFILE })
    render(<PensionProfileSection bank="hantu" number="111" />)
    const deducted = await screen.findByLabelText('2025 세액공제')

    await userEvent.clear(deducted)
    await userEvent.type(deducted, '10000000')

    expect(
      await screen.findByText('2025년 세액공제 금액이 납입액보다 큽니다.'),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: '과세 정보 저장' }),
    ).toBeDisabled()
  })
})
