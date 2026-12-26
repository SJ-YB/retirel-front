import { cleanup, render as rtlRender, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import ReturnSection from './ReturnSection'
import { apiClient } from '../../api'

vi.mock('../../api', () => ({ apiClient: { get: vi.fn() } }))

const mockedGet = vi.mocked(apiClient.get)

function render(ui: ReactElement) {
  return rtlRender(<MemoryRouter>{ui}</MemoryRouter>)
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('ReturnSection', () => {
  it('구간 수익률과 연율, 그래프를 보여준다', async () => {
    mockedGet.mockResolvedValue({
      data: [
        { date: '2024-12-26', cumulative: 0 },
        { date: '2025-12-26', cumulative: 0.05 },
        { date: '2026-12-26', cumulative: 0.21 },
      ],
    })

    render(
      <ReturnSection start="2024-12-26" rangeLabel="2Y" isMobile={false} />,
    )

    expect(await screen.findByTestId('return-cumulative')).toHaveTextContent(
      '+21.00%',
    )
    expect(screen.getByTestId('return-annualized')).toHaveTextContent(
      '연평균 +',
    )
    expect(screen.getByTestId('return-chart')).toBeInTheDocument()
    expect(mockedGet).toHaveBeenCalledWith('/v1/net-worth/return-trend', {
      params: { start: '2024-12-26' },
    })
  })

  it('전체 기간이면 시작일 없이 부르고, 실패하면 안내한다', async () => {
    mockedGet.mockRejectedValue(new Error('x'))
    render(<ReturnSection start={null} rangeLabel="전체" isMobile />)
    expect(
      await screen.findByText('수익률 추이를 불러오지 못했습니다'),
    ).toBeInTheDocument()
    expect(mockedGet).toHaveBeenCalledWith('/v1/net-worth/return-trend', {
      params: {},
    })
  })
})
