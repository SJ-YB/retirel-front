import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import IsaProfileSection from './IsaProfileSection'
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
const URL = '/v1/accounts/hantu/222/isa-profile'

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('IsaProfileSection', () => {
  it('불러온 값을 수정해 저장한다', async () => {
    mockedGet.mockResolvedValue({
      data: {
        opened_on: '2023-03-02',
        low_income: false,
        principal: '5000000',
      },
    })
    mockedPut.mockResolvedValue({ data: {} })
    render(<IsaProfileSection bank="hantu" number="222" />)

    await waitFor(() =>
      expect(screen.getByLabelText('가입일')).toHaveValue('2023-03-02'),
    )
    await userEvent.click(screen.getByLabelText('서민형·농어민형'))
    await userEvent.click(
      screen.getByRole('button', { name: '과세 정보 저장' }),
    )

    await waitFor(() =>
      expect(mockedPut).toHaveBeenCalledWith(URL, {
        opened_on: '2023-03-02',
        low_income: true,
        principal: '5000000',
      }),
    )
  })
})
