import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import ReturnsPage from './ReturnsPage'
import { apiClient } from '../api'

vi.mock('../api', () => ({ apiClient: { get: vi.fn() } }))

const mockedGet = vi.mocked(apiClient.get)

const TREND = [
  { date: '2024-10-15', cumulative: 0 },
  { date: '2024-12-31', cumulative: 0.1 },
  { date: '2025-06-30', cumulative: -0.12 }, // 1.1 → 0.88 = -20%
  { date: '2025-12-31', cumulative: 0.32 },
  { date: '2026-12-26', cumulative: 0.21 },
]

const BENCHMARKS = [
  {
    key: 'sp500',
    name: 'S&P 500 (SPY)',
    ticker: 'SPY',
    points: [
      { date: '2024-01-02', cumulative: 0 },
      { date: '2024-10-15', cumulative: 0.1 },
      { date: '2024-12-31', cumulative: 0.21 },
      { date: '2025-12-31', cumulative: 0.331 },
      { date: '2026-12-26', cumulative: 0.4641 },
    ],
  },
]

function respond(
  annual: unknown = {
    start: '2024-10-15',
    end: '2026-12-26',
    years: 2.2,
    cumulative: 0.21,
    annualized: 0.219,
  },
) {
  mockedGet.mockImplementation((url: string) =>
    Promise.resolve({
      data:
        url === '/v1/net-worth/annualized-return'
          ? annual
          : url === '/v1/net-worth/benchmark-trend'
            ? BENCHMARKS
            : TREND,
    }),
  )
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('ReturnsPage', () => {
  it('요약·연도별·최대 낙폭과 설명을 보여준다', async () => {
    respond()
    render(<ReturnsPage />)

    expect(await screen.findByTestId('returns-annualized')).toHaveTextContent(
      '+21.90%',
    )
    // 실질 = 1.219 / 1.03 - 1 = 18.35%
    expect(screen.getByTestId('returns-real')).toHaveTextContent('+18.35%')
    expect(screen.getByTestId('returns-cumulative')).toHaveTextContent(
      '+21.00%',
    )
    expect(screen.getByTestId('returns-drawdown')).toHaveTextContent('-20.00%')
    const rows = within(screen.getByTestId('returns-yearly')).getAllByRole(
      'row',
    )
    // 머리글 + 2026, 2025, 2024
    expect(rows).toHaveLength(4)
    expect(rows[1]).toHaveTextContent('2026')
    expect(rows[1]).toHaveTextContent('(일부)')
    expect(screen.getByText('시간가중수익률(TWR)이란')).toBeInTheDocument()
    expect(screen.getByText('어떻게 받아들여야 하나')).toBeInTheDocument()
  })

  it('지수를 우리 자산과 같은 날부터 비교한다', async () => {
    respond()
    render(<ReturnsPage />)

    // 우리 첫날(2024-10-15, 1.1) 기준 → 1.4641 / 1.1 − 1 = 33.10%
    const row = await screen.findByTestId('returns-compare-sp500')
    expect(row).toHaveTextContent('S&P 500 (SPY)')
    expect(row).toHaveTextContent('+33.10%')
    expect(screen.getByTestId('returns-compare-ours')).toHaveTextContent(
      '+21.00%',
    )
    // 연도별 표에도 지수 열: 2025년 = 1.331 / 1.21 − 1 = 10.00%
    const yearly = screen.getByTestId('returns-yearly')
    expect(within(yearly).getByText('S&P 500')).toBeInTheDocument()
    expect(within(yearly).getAllByText('+10.00%').length).toBeGreaterThan(0)
  })

  it('구간을 바꾸면 그 구간 첫날 기준으로 다시 계산한다', async () => {
    respond()
    render(<ReturnsPage />)
    expect(await screen.findByTestId('returns-window')).toHaveTextContent(
      '+21.00%',
    )
    await userEvent.click(screen.getByText('1Y'))
    // 2025-12-26 이후 첫 점(2025-12-31, 1.32) 기준 → 1.21 / 1.32 - 1
    expect(screen.getByTestId('returns-window')).toHaveTextContent('-8.33%')
  })

  it('1년 미만이면 연평균 대신 안내한다', async () => {
    respond(null)
    render(<ReturnsPage />)
    expect(
      await screen.findByText(/연평균은 아직 계산하지 않습니다/),
    ).toBeInTheDocument()
  })
})
