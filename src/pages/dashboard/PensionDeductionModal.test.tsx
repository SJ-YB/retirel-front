import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import PensionDeductionModal from './PensionDeductionModal'
import { apiClient } from '../../api'

vi.mock('../../api', () => ({
  apiClient: { get: vi.fn(), put: vi.fn() },
}))

const { showToast } = vi.hoisted(() => ({ showToast: vi.fn() }))
vi.mock('../../stores', () => ({
  useUiStore: () => ({ showToast }),
}))

const mockedGet = vi.mocked(apiClient.get)
const mockedPut = vi.mocked(apiClient.put)

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('PensionDeductionModal', () => {
  it('소유자의 공제 내역을 불러와 수정·저장한다', async () => {
    mockedGet.mockResolvedValue({
      data: [
        {
          owner: '최영범',
          entered: true,
          years: [{ year: 2022, deducted: '7000000' }],
          total_deducted: '7000000',
        },
        { owner: '김시진', entered: false, years: [], total_deducted: '0' },
      ],
    })
    mockedPut.mockResolvedValue({ data: {} })
    const onSaved = vi.fn()
    render(
      <PensionDeductionModal
        owner="최영범"
        onClose={() => {}}
        onSaved={onSaved}
      />,
    )

    expect(await screen.findByLabelText('2022 공제 대상금액')).toHaveValue(
      '7,000,000',
    )
    expect(screen.getByTestId('deduction-total')).toHaveTextContent(
      '₩ 7,000,000',
    )
    await userEvent.click(screen.getByRole('button', { name: '저장' }))

    await waitFor(() =>
      expect(mockedPut).toHaveBeenCalledWith(
        `/v1/pension-deductions/${encodeURIComponent('최영범')}`,
        { years: [{ year: 2022, deducted: '7000000' }] },
      ),
    )
    expect(onSaved).toHaveBeenCalled()
  })

  it('미입력 소유자는 빈 내역으로 저장할 수 있다', async () => {
    mockedGet.mockResolvedValue({ data: [] })
    mockedPut.mockResolvedValue({ data: {} })
    render(
      <PensionDeductionModal
        owner="김시진"
        onClose={() => {}}
        onSaved={() => {}}
      />,
    )
    expect(
      await screen.findByText('공제받은 해가 없습니다'),
    ).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '저장' }))
    await waitFor(() =>
      expect(mockedPut).toHaveBeenCalledWith(
        `/v1/pension-deductions/${encodeURIComponent('김시진')}`,
        { years: [] },
      ),
    )
  })
})
