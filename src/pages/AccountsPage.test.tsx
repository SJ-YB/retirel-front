import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import AccountsPage from './AccountsPage'
import { apiClient } from '../api'
import type {
  AccountApiResponse,
  AccountSummaryApiResponse,
} from '../types/account'

vi.mock('../api', () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}))

// vi.mock 팩토리는 호이스팅되므로, 그 안에서 참조하는 스파이도 vi.hoisted로
// 함께 끌어올려 테스트가 보는 것과 같은 인스턴스를 보장한다.
const { showToast } = vi.hoisted(() => ({ showToast: vi.fn() }))
vi.mock('../stores', () => ({
  useUiStore: () => ({ showToast }),
}))

// 자격증명·동기화 섹션은 계좌 수정 모달에서만 쓰이고 각자 API를 부르므로 비운다.
vi.mock('./accounts/AccountCredentialSection', () => ({ default: () => null }))
vi.mock('./accounts/AccountSyncSection', () => ({ default: () => null }))

const mockedGet = vi.mocked(apiClient.get)

function account(
  overrides: Partial<AccountApiResponse> = {},
): AccountApiResponse {
  return {
    number: '123-456-789012',
    owner: '남편',
    bank: 'hantu',
    nickname: '주거래 계좌',
    type: 'brokerage',
    ...overrides,
  }
}

// 연동 계좌의 요약. 평가액 1,000,000원(국내 600,000 + 해외 환산 400,000),
// 매수원가 800,000원 → 평가손익 200,000원(+25%).
function summary(
  overrides: Partial<AccountSummaryApiResponse> = {},
): AccountSummaryApiResponse {
  return {
    number: '123-456-789012',
    owner: '남편',
    bank: 'hantu',
    nickname: '주거래 계좌',
    type: 'brokerage',
    balance_kind: 'valuation',
    balance_krw: '1000000',
    has_valuation: true,
    valuation_date: '2026-12-02',
    krw_assets: '600000',
    usd_assets: '293.21',
    net_worth_krw: '1000000',
    held_stocks: 3,
    transactions: 42,
    cost_basis: '800000',
    unrealized_gain: '200000',
    unpriced_tickers: [],
    unconverted_transactions: 0,
    ...overrides,
  }
}

// 계좌 목록과 계좌별 요약을 돌려준다. 다시 불러올 때마다 최신 배열을 본다.
// summaries가 Error면 요약 API가 실패한다.
function serve(state: {
  accounts: AccountApiResponse[]
  summaries?: AccountSummaryApiResponse[] | Error
}) {
  mockedGet.mockImplementation(async (url: string) => {
    if (url === '/v1/accounts') return { data: state.accounts }
    if (url === '/v1/accounts/summary') {
      if (state.summaries instanceof Error) throw state.summaries
      return { data: state.summaries ?? [] }
    }
    throw new Error(`unexpected GET ${url}`)
  })
}

async function findCard(id: string): Promise<HTMLElement> {
  return screen.findByTestId(`account-card-${id}`)
}

// 요약을 받아 카드에 금액이 그려질 때까지 기다린다.
async function settled() {
  await waitFor(() =>
    expect(mockedGet).toHaveBeenCalledWith('/v1/accounts/summary'),
  )
}

// 테스트 환경에서는 antd Modal의 aria-labelledby가 모두 같은 id라 접근성 이름으로
// 모달을 구분할 수 없다. 제목 텍스트에서 dialog 요소를 거슬러 찾는다.
async function findDialog(title: string): Promise<HTMLElement> {
  const heading = await screen.findByText(title)
  const dialog = heading.closest<HTMLElement>('[role="dialog"]')
  if (!dialog) throw new Error(`dialog not found: ${title}`)
  return dialog
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

describe('AccountsPage', () => {
  it('등록된 계좌를 표시하고 대출은 부르지 않는다', async () => {
    serve({ accounts: [account()] })

    render(<AccountsPage />)

    expect(await screen.findByText('주거래 계좌')).toBeInTheDocument()
    // 대출은 자산 화면 부채 탭에서 관리한다.
    expect(mockedGet).not.toHaveBeenCalledWith('/v1/loans')
    expect(screen.queryByText('LOANS')).toBeNull()
  })

  it('계좌 등록 모달에는 대출 전환 없이 계좌 폼만 열린다', async () => {
    const user = userEvent.setup()
    serve({ accounts: [] })

    render(<AccountsPage />)
    await screen.findByText('등록된 계좌가 없습니다')

    await user.click(screen.getAllByRole('button', { name: /New Account/ })[0])
    const dialog = await findDialog('계좌 등록')
    expect(within(dialog).getByLabelText('계좌번호')).toBeInTheDocument()
    expect(within(dialog).queryByText('대출')).toBeNull()
  })

  it('계좌 카드에 요약 API의 잔액·종목 수·평가손익률·국내/해외 비중·거래 수를 보인다', async () => {
    const savings = {
      number: '1002-111',
      owner: '아내',
      bank: 'woori' as const,
      nickname: '적금',
      type: 'savings' as const,
    }
    serve({
      accounts: [account(), account(savings)],
      summaries: [
        summary(),
        summary({
          ...savings,
          balance_kind: 'principal',
          balance_krw: '3500000',
          has_valuation: false,
          valuation_date: null,
          krw_assets: null,
          usd_assets: null,
          net_worth_krw: null,
          held_stocks: 0,
          transactions: 7,
          cost_basis: null,
          unrealized_gain: null,
        }),
      ],
    })

    render(<AccountsPage />)

    const card = await findCard('hantu-123-456-789012')
    await waitFor(() =>
      expect(within(card).getByTestId('account-balance')).toHaveTextContent(
        '1,000,000원',
      ),
    )
    const line = within(card).getByTestId('account-summary-line')
    expect(line).toHaveTextContent('3종목')
    expect(line).toHaveTextContent('평가손익률 +25.00%')
    expect(within(card).getByTestId('account-domestic')).toHaveTextContent(
      '60%',
    )
    expect(within(card).getByTestId('account-overseas')).toHaveTextContent(
      '40%',
    )
    expect(within(card).getByTestId('account-transactions')).toHaveTextContent(
      '42',
    )
    // 계좌 통화 배지와 통화별 계좌 수는 없다.
    expect(within(card).queryByText('KRW')).toBeNull()
    expect(screen.queryByText('KRW ACCOUNTS')).toBeNull()
    expect(screen.queryByText('USD ACCOUNTS')).toBeNull()

    // 연동하지 않는 예적금 계좌의 잔액은 납입원금이다.
    const savingsCard = await findCard('woori-1002-111')
    expect(
      within(savingsCard).getByTestId('account-balance'),
    ).toHaveTextContent('3,500,000원')
    expect(
      within(savingsCard).getByTestId('account-summary-line'),
    ).toHaveTextContent('납입원금')
    expect(
      within(savingsCard).getByTestId('account-domestic'),
    ).toHaveTextContent('—')

    // TOTAL ASSETS = 1,000,000 + 3,500,000
    expect(screen.getByText('₩ 4.5M')).toBeInTheDocument()
  })

  it('주택청약 계좌의 잔액은 납입원금이다', async () => {
    const housing = {
      number: '1002-222',
      owner: '남편',
      bank: 'woori' as const,
      nickname: '청약',
      type: 'housing_subscription' as const,
    }
    serve({
      accounts: [account(housing)],
      summaries: [
        summary({
          ...housing,
          balance_kind: 'principal',
          balance_krw: '2400000',
          has_valuation: false,
          valuation_date: null,
          krw_assets: null,
          usd_assets: null,
          net_worth_krw: null,
          held_stocks: 0,
          transactions: 24,
          cost_basis: null,
          unrealized_gain: null,
        }),
      ],
    })

    render(<AccountsPage />)

    const card = await findCard('woori-1002-222')
    await waitFor(() =>
      expect(within(card).getByTestId('account-balance')).toHaveTextContent(
        '2,400,000원',
      ),
    )
    expect(within(card).getByTestId('account-summary-line')).toHaveTextContent(
      '납입원금',
    )
  })

  it('평가가 없는 연동 계좌는 0원이 아니라 평가 전으로 보이고 합계에서 빠진다', async () => {
    const other = { number: '999-1', nickname: '새 계좌' }
    serve({
      accounts: [account(), account(other)],
      summaries: [
        summary(),
        summary({
          ...other,
          balance_krw: null,
          has_valuation: false,
          valuation_date: null,
          krw_assets: null,
          usd_assets: null,
          net_worth_krw: null,
          held_stocks: 2,
          transactions: 5,
          cost_basis: '500000',
          unrealized_gain: null,
        }),
      ],
    })

    render(<AccountsPage />)

    const card = await findCard('hantu-999-1')
    await waitFor(() =>
      expect(within(card).getByTestId('account-balance')).toHaveTextContent(
        '평가 전',
      ),
    )
    expect(within(card).queryByText(/0원/)).toBeNull()
    expect(within(card).getByTestId('account-summary-line')).toHaveTextContent(
      '평가손익률 —',
    )
    // 합계에는 잔액을 아는 계좌(1,000,000원)만 더한다.
    expect(screen.getByText('₩ 1.0M')).toBeInTheDocument()
  })

  it('평가손익률은 평가손익을 매수원가로 나눈 값이고 손실은 음수로 보인다', async () => {
    serve({
      accounts: [account()],
      summaries: [
        summary({ cost_basis: '1250000', unrealized_gain: '-250000' }),
      ],
    })

    render(<AccountsPage />)

    const card = await findCard('hantu-123-456-789012')
    await waitFor(() =>
      expect(
        within(card).getByTestId('account-summary-line'),
      ).toHaveTextContent('평가손익률 -20.00%'),
    )
  })

  it('요약 API가 실패하면 오류 토스트를 띄우고 금액을 지어내지 않는다', async () => {
    serve({ accounts: [account()], summaries: new Error('boom') })

    render(<AccountsPage />)

    const card = await findCard('hantu-123-456-789012')
    await settled()
    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'error' }),
      ),
    )
    expect(within(card).getByTestId('account-balance')).toHaveTextContent('—')
    expect(within(card).getByTestId('account-domestic')).toHaveTextContent('—')
    expect(within(card).getByTestId('account-overseas')).toHaveTextContent('—')
    expect(within(card).getByTestId('account-transactions')).toHaveTextContent(
      '—',
    )
    expect(within(card).queryByText(/\d/)).toBeNull()
    // 합계도 0원이 아니라 —다.
    expect(screen.queryByText(/₩/)).toBeNull()
  })
})
