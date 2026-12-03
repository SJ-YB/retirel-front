import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import DashboardPage from './DashboardPage'
import { apiClient } from '../api'
import type {
  NetWorthPointResponse,
  NetWorthSummaryResponse,
} from '../types/networth'

vi.mock('../api', () => ({
  apiClient: { get: vi.fn(), post: vi.fn() },
}))

const { showToast } = vi.hoisted(() => ({ showToast: vi.fn() }))
vi.mock('../stores', () => ({
  useUiStore: () => ({ showToast }),
}))

// recharts는 jsdom에서 0px 컨테이너 때문에 아무것도 그리지 않는다. 차트 자체는
// 이 테스트의 관심사가 아니므로 전달받은 점 개수·통화·값만 드러내는 스텁으로 바꾼다.
vi.mock('../components/charts/TrendChart', () => ({
  default: ({
    points,
    currency,
  }: {
    points: { value: number }[]
    currency: string
  }) => (
    <div data-testid="trend-chart">
      {points.length} points {currency} [{points.map((p) => p.value).join(',')}]
    </div>
  ),
}))
vi.mock('../components/charts/AllocationDonut', () => ({ default: () => null }))
vi.mock('../components/charts/DividendBars', () => ({ default: () => null }))
vi.mock('../components/charts/PrincipalChart', () => ({ default: () => null }))

const mockedGet = vi.mocked(apiClient.get)

// 채권 비중 카드의 '자산군 지정하기' 링크가 라우터 컨텍스트를 필요로 한다.
function renderPage() {
  return render(
    <MemoryRouter>
      <DashboardPage />
    </MemoryRouter>,
  )
}
const mockedPost = vi.mocked(apiClient.post)

// 추이 한 점. 순자산 합계(total_*)를 따로 주지 않으면 대출·보증금·청약이 없는
// 것으로 보고 주식 평가액(net_worth_*)과 같게 둔다.
function point(
  overrides: Partial<NetWorthPointResponse> = {},
): NetWorthPointResponse {
  const base = {
    date: '2026-09-13',
    krw_assets: '1000000',
    usd_assets: '100.00',
    usdkrw: '1400',
    net_worth_krw: '1140000',
    net_worth_usd: '814.29',
    housing_subscription_krw: '0',
    savings_krw: '0',
    rental_deposit_krw: '0',
    loan_krw: '0',
    accounts: 1,
    ...overrides,
  }
  return {
    ...base,
    total_net_worth_krw: overrides.total_net_worth_krw ?? base.net_worth_krw,
    total_net_worth_usd: overrides.total_net_worth_usd ?? base.net_worth_usd,
  }
}

function summary(
  overrides: Partial<NetWorthSummaryResponse> = {},
): NetWorthSummaryResponse {
  return {
    date: '2026-09-13',
    stock_krw: '1140000',
    housing_subscription_krw: '0',
    savings_krw: '0',
    rental_deposit_krw: '0',
    loan_krw: '0',
    net_worth_krw: '1140000',
    ...overrides,
  }
}

/**
 * URL별로 응답을 갈라 주는 apiClient.get 스텁. extra에 없는 URL은 실패한다.
 * 순자산 요약은 extra에 없으면 추이 마지막 점의 주식 평가액만 있는 것으로 준다.
 */
function respond(
  trend: NetWorthPointResponse[],
  running = false,
  extra: Record<string, unknown> = {},
) {
  mockedGet.mockImplementation((url: string) => {
    if (url === '/v1/net-worth/trend') {
      return Promise.resolve({ data: trend })
    }
    if (url === '/v1/net-worth/refresh') {
      return Promise.resolve({ data: { running, started: false } })
    }
    if (url in extra) return Promise.resolve({ data: extra[url] })
    if (url === '/v1/net-worth/summary' && trend.length > 0) {
      const last = trend[trend.length - 1]
      return Promise.resolve({
        data: summary({
          date: last.date,
          stock_krw: last.net_worth_krw,
          net_worth_krw: last.total_net_worth_krw,
        }),
      })
    }
    return Promise.reject(new Error('unhandled'))
  })
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

describe('DashboardPage', () => {
  it('마지막 평가 시점의 순자산을 원화로 크게 보여준다', async () => {
    respond([
      point({ date: '2026-09-12', net_worth_krw: '1000000' }),
      point({ date: '2026-09-13', net_worth_krw: '1140000', accounts: 2 }),
    ])

    renderPage()

    expect(await screen.findByText('1,140,000')).toBeInTheDocument()
    expect(screen.getByText(/기준일 2026 09 13 · 2개 계좌/)).toBeInTheDocument()
    // 환율은 평가에 실제로 쓴 그 날의 값을 보여준다.
    expect(screen.getByText('₩ 1400.00')).toBeInTheDocument()
  })

  it('통화를 바꾸면 그 날의 환율로 환산된 달러 순자산을 보여준다', async () => {
    respond([point()])

    renderPage()
    await screen.findByText('1,140,000')

    const [heroToggle] = screen.getAllByRole('button', { name: 'USD' })
    await userEvent.click(heroToggle)

    expect(screen.getByText('814')).toBeInTheDocument()
  })

  it('추이 차트는 날짜별 순자산 합계를 그리고 구간 변동도 합계로 낸다', async () => {
    // 주식 평가액은 오르지만 대출을 반영한 순자산은 1,000,000 → 1,200,000.
    respond([
      point({
        date: '2026-09-11',
        net_worth_krw: '3000000',
        loan_krw: '2000000',
        total_net_worth_krw: '1000000',
      }),
      point({
        date: '2026-09-12',
        net_worth_krw: '3500000',
        loan_krw: '2400000',
        total_net_worth_krw: '1100000',
      }),
      point({
        date: '2026-09-13',
        net_worth_krw: '4000000',
        loan_krw: '2800000',
        total_net_worth_krw: '1200000',
      }),
    ])

    renderPage()

    expect(await screen.findByTestId('trend-chart')).toHaveTextContent(
      '3 points KRW [1000000,1100000,1200000]',
    )
    expect(screen.getByText('+₩ 200K')).toBeInTheDocument()
    expect(screen.getByText('(+20.00%)')).toBeInTheDocument()
  })

  it('USD 차트는 total_net_worth_usd를 그린다', async () => {
    respond([
      point({ net_worth_usd: '2000.00', total_net_worth_usd: '500.00' }),
    ])

    renderPage()
    await screen.findByTestId('trend-chart')

    const usdToggles = screen.getAllByRole('button', { name: 'USD' })
    await userEvent.click(usdToggles[usdToggles.length - 1])

    expect(screen.getByTestId('trend-chart')).toHaveTextContent(
      '1 points USD [500]',
    )
  })

  it('추이 마지막 점과 HERO 순자산이 같다', async () => {
    respond(
      [
        point({ date: '2026-09-12', total_net_worth_krw: '900000' }),
        point({
          date: '2026-09-13',
          net_worth_krw: '1200000',
          loan_krw: '200000',
          total_net_worth_krw: '1000000',
        }),
      ],
      false,
      {
        '/v1/net-worth/summary': summary({
          stock_krw: '1200000',
          loan_krw: '200000',
          net_worth_krw: '1000000',
        }),
      },
    )

    renderPage()

    expect(await screen.findByText('1,000,000')).toBeInTheDocument()
    expect(screen.getByTestId('trend-chart')).toHaveTextContent(
      '[900000,1000000]',
    )
  })

  it('기본 구간(6M)의 시작일을 붙여 추이를 조회한다', async () => {
    respond([point()])

    renderPage()

    await waitFor(() =>
      expect(mockedGet).toHaveBeenCalledWith(
        '/v1/net-worth/trend',
        expect.objectContaining({
          params: { start: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) },
        }),
      ),
    )
  })

  it('전체 구간은 시작일 없이 조회한다', async () => {
    respond([point()])

    renderPage()
    await screen.findByText('1,140,000')

    await userEvent.click(screen.getByRole('button', { name: '전체' }))

    await waitFor(() =>
      expect(mockedGet).toHaveBeenCalledWith('/v1/net-worth/trend', {
        params: {},
      }),
    )
  })

  it('평가된 순자산이 없으면 안내 문구를 보여준다', async () => {
    respond([])

    renderPage()

    expect(
      await screen.findByText(/아직 평가된 순자산이 없습니다/),
    ).toBeInTheDocument()
    // 순자산·지표 자리에 목 값 대신 '—'를 보여준다.
    expect(screen.getAllByText('—').length).toBeGreaterThan(1)
  })

  it('평가 손익·부채·보증금·배당을 실제 응답으로 계산해 보여준다', async () => {
    const year = new Date().getFullYear()
    respond(
      [
        point({
          date: '2026-08-13',
          krw_assets: '800000',
          usd_assets: '100.00',
        }),
        point({
          date: '2026-09-13',
          krw_assets: '1000000',
          usd_assets: '110.00',
          net_worth_krw: '1200000',
        }),
      ],
      false,
      {
        '/v1/net-worth/principal-trend': [
          {
            date: '2026-09-13',
            stock: '1000000',
            savings: '0',
            housing_subscription: '0',
            total: '1000000',
          },
        ],
        '/v1/loans': [
          {
            id: 'l1',
            alias: '주담대',
            principal: '300000000',
            balance: '250000000',
            interest_rate: '3.5',
            maturity_date: '2040-01-01',
            created_at: null,
            updated_at: null,
          },
        ],
        '/v1/rental-deposits': [
          {
            id: 'd1',
            alias: '전세',
            amount: '180000000',
            maturity_date: '2099-08-31',
            created_at: null,
            updated_at: null,
          },
        ],
        // 대출·보증금이 순자산에 들어가도 평가 손익은 주식 평가액 기준이다.
        '/v1/net-worth/summary': summary({
          stock_krw: '1200000',
          rental_deposit_krw: '180000000',
          loan_krw: '250000000',
          net_worth_krw: '-68800000',
        }),
        '/v1/dividends/monthly-trend': [
          {
            month: `${year}-03`,
            domestic: '12345',
            overseas: '0',
            overseas_usd: '0',
            estimated: '0',
            total: '12345',
          },
        ],
      },
    )

    renderPage()

    // 평가액 1,200,000 vs 매수원가 1,000,000
    expect(await screen.findByText('+20.00%')).toBeInTheDocument()
    expect(screen.getByText('+200,000원')).toBeInTheDocument()
    expect(mockedGet).toHaveBeenCalledWith('/v1/net-worth/principal-trend', {
      params: { start: '2026-09-13', end: '2026-09-13' },
    })
    // 국내 800,000 → 1,000,000 (+25%), 미국 $100 → $110 (+10%)
    expect(screen.getByText('₩ 1.0M')).toBeInTheDocument()
    expect(screen.getByText('▲ +25.00%')).toBeInTheDocument()
    expect(screen.getByText('$ 110')).toBeInTheDocument()
    expect(screen.getByText('▲ +10.00%')).toBeInTheDocument()
    // 부채 카드는 대출금액(3억)이 아니라 현재 잔액(2.5억)을 보여준다.
    expect(screen.getByText('₩ 250.0M')).toBeInTheDocument()
    expect(screen.getByText('평균 금리 3.50% · 1건')).toBeInTheDocument()
    expect(screen.getByText('₩ 180.0M')).toBeInTheDocument()
    expect(screen.getByText("임대 · 만기 '99.08")).toBeInTheDocument()
    expect(
      screen.getByText(`${year} 배당 · 세후`).nextElementSibling,
    ).toHaveTextContent('12,345원')
  })

  it('HERO 순자산은 백엔드 순자산 합계이고 대출만큼 주식 평가액보다 작다', async () => {
    respond([point({ net_worth_krw: '1200000' })], false, {
      '/v1/net-worth/summary': summary({
        stock_krw: '1200000',
        housing_subscription_krw: '100000',
        savings_krw: '50000',
        rental_deposit_krw: '500000',
        loan_krw: '850000',
        net_worth_krw: '1000000',
      }),
    })

    renderPage()

    expect(await screen.findByText('1,000,000')).toBeInTheDocument()
    expect(screen.queryByText('1,200,000')).not.toBeInTheDocument()
  })

  it('USD로 바꾸면 HERO 순자산을 추이 마지막 날 환율로 환산한다', async () => {
    respond([point({ usdkrw: '1400' })], false, {
      '/v1/net-worth/summary': summary({
        stock_krw: '1400000',
        loan_krw: '420000',
        net_worth_krw: '980000',
      }),
    })

    renderPage()
    await screen.findByText('980,000')

    const [heroToggle] = screen.getAllByRole('button', { name: 'USD' })
    await userEvent.click(heroToggle)

    expect(screen.getByText('700')).toBeInTheDocument()
  })

  it('순자산 요약을 불러오지 못하면 HERO는 —로 두고 나머지는 보여준다', async () => {
    mockedGet.mockImplementation((url: string) => {
      if (url === '/v1/net-worth/trend') {
        return Promise.resolve({ data: [point()] })
      }
      return Promise.reject(new Error('boom'))
    })

    renderPage()

    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith({
        message: '순자산을 불러오지 못했습니다',
        type: 'error',
      }),
    )
    // 추이와 KPI 카드는 그대로 그린다.
    expect(await screen.findByTestId('trend-chart')).toBeInTheDocument()
    expect(screen.getByText('₩ 1.0M')).toBeInTheDocument()
    // 주식 평가액(1,140,000)을 순자산처럼 보여주지 않는다.
    expect(screen.queryByText('1,140,000')).not.toBeInTheDocument()
    expect(
      screen.getByText('NET WORTH · 순자산').nextElementSibling,
    ).toHaveTextContent('—')
  })

  it('순자산 구성 요소 줄과 주식 평가액 안내 문구를 보여주지 않는다', async () => {
    respond([point()], false, {
      '/v1/net-worth/summary': summary({
        housing_subscription_krw: '100000',
        rental_deposit_krw: '500000',
        loan_krw: '300000',
        net_worth_krw: '1440000',
      }),
    })

    renderPage()
    await screen.findByText('1,440,000')

    // HERO 카드에 구성 요소(주식·청약·보증금·대출) 줄이 없다.
    const hero = screen.getByText('NET WORTH · 순자산').closest('.card')
    expect(hero).not.toBeNull()
    expect(hero).not.toHaveTextContent(/청약|보증금|대출|주식/)
    expect(
      screen.queryByText(/최신일만 부채·보증금 반영/),
    ).not.toBeInTheDocument()
    expect(screen.queryByText(/차트는 주식 평가액/)).not.toBeInTheDocument()
  })

  it('새로고침을 누르면 갱신을 요청하고 끝나면 추이를 다시 읽는다', async () => {
    respond([point()])
    mockedPost.mockResolvedValue({ data: { running: true, started: true } })

    renderPage()
    await screen.findByText('1,140,000')
    const trendCallsBefore = mockedGet.mock.calls.filter(
      ([url]) => url === '/v1/net-worth/trend',
    ).length

    await userEvent.click(screen.getByRole('button', { name: '순자산 갱신' }))

    expect(mockedPost).toHaveBeenCalledWith('/v1/net-worth/refresh')
    expect(showToast).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'info' }),
    )
    // 상태 폴링에서 running=false가 오면 추이를 한 번 더 읽는다.
    await waitFor(
      () =>
        expect(
          mockedGet.mock.calls.filter(([url]) => url === '/v1/net-worth/trend')
            .length,
        ).toBeGreaterThan(trendCallsBefore),
      { timeout: 5000 },
    )
  })
})
