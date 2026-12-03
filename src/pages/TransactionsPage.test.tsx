import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import TransactionsPage from './TransactionsPage'
import { apiClient } from '../api'
import type { TransactionApiResponse } from '../types/transaction'

vi.mock('../api', () => ({
  apiClient: { get: vi.fn() },
}))

const { showToast } = vi.hoisted(() => ({ showToast: vi.fn() }))
vi.mock('../stores', () => ({
  useUiStore: () => ({ showToast }),
}))

const mockedGet = vi.mocked(apiClient.get)

function tx(
  overrides: Partial<TransactionApiResponse> = {},
): TransactionApiResponse {
  return {
    id: 'tx-1',
    account: { bank: 'hantu', number: '12345678-01' },
    type: 'dividend',
    traded_at: '2026-09-15',
    amount: { currency: 'usd', amount: '26.90' },
    // 거래일 환율 1400 으로 환산한 세전 원화 금액.
    amount_krw: '37660',
    ticker: 'O',
    name: 'REALTY INCOME',
    quantity: null,
    fee: null,
    tax: { currency: 'usd', amount: '4.04' },
    manual: false,
    ...overrides,
  }
}

function serve(transactions: TransactionApiResponse[]) {
  mockedGet.mockImplementation(async (url: string) => {
    if (url === '/v1/transactions') return { data: transactions }
    if (url === '/v1/accounts') return { data: [] }
    return { data: { data: [] } }
  })
}

afterEach(() => {
  vi.clearAllMocks()
})

describe('TransactionsPage 배당', () => {
  it('배당 금액은 세금을 뺀 실수령액만 보인다', async () => {
    serve([tx()])

    render(<TransactionsPage />)

    expect(await screen.findByText('+ $ 22.86')).toBeInTheDocument()
    expect(screen.queryByText(/26\.90/)).not.toBeInTheDocument()
    expect(screen.queryByText(/세금/)).not.toBeInTheDocument()
  })

  it('추정 배당에는 추정 표시를 붙인다', async () => {
    serve([tx({ estimated: true })])

    render(<TransactionsPage />)

    expect(await screen.findByText('추정')).toBeInTheDocument()
  })

  it('실수령 배당에는 추정 표시가 없다', async () => {
    serve([tx({ estimated: false })])

    render(<TransactionsPage />)

    await screen.findByText('+ $ 22.86')
    expect(screen.queryByText('추정')).not.toBeInTheDocument()
  })

  it('세금이 없는 배당은 금액 그대로 보인다', async () => {
    serve([tx({ tax: null })])

    render(<TransactionsPage />)

    expect(await screen.findByText('+ $ 26.90')).toBeInTheDocument()
  })

  it('매수 금액은 세금과 무관하게 그대로 보인다', async () => {
    serve([
      tx({
        type: 'buy',
        quantity: '10',
        amount: { currency: 'usd', amount: '560.00' },
        tax: { currency: 'usd', amount: '1.00' },
      }),
    ])

    render(<TransactionsPage />)

    expect(await screen.findByText('- $ 560.00')).toBeInTheDocument()
  })
})

describe('TransactionsPage 원화 금액', () => {
  it('달러 거래는 백엔드가 거래일 환율로 환산한 원화 금액을 보인다', async () => {
    // 환율 1400 으로 100 달러 = 140,000원.
    serve([
      tx({
        type: 'buy',
        quantity: '1',
        amount: { currency: 'usd', amount: '100.00' },
        amount_krw: '140000',
        tax: null,
      }),
    ])

    render(<TransactionsPage />)

    expect(await screen.findByTestId('tx-amount-krw')).toHaveTextContent(
      '140,000원',
    )
    expect(screen.getByText('− ₩ 140K')).toBeInTheDocument()
  })

  it('배당의 원화 금액은 세후 금액 비율로 보인다', async () => {
    serve([tx()])

    render(<TransactionsPage />)

    // 37,660원 × 22.86 / 26.90 = 32,004원
    expect(await screen.findByTestId('tx-amount-krw')).toHaveTextContent(
      '32,004원',
    )
  })

  it('환율이 없어 원화 금액이 null 이면 — 로 보이고 일별 합계도 — 로 둔다', async () => {
    serve([
      tx({
        type: 'buy',
        quantity: '1',
        amount: { currency: 'usd', amount: '100.00' },
        amount_krw: null,
        tax: null,
      }),
    ])

    render(<TransactionsPage />)

    expect(await screen.findByTestId('tx-amount-krw')).toHaveTextContent('—')
    expect(screen.queryByText(/₩/)).not.toBeInTheDocument()
    expect(screen.queryByText(/원$/)).not.toBeInTheDocument()
  })

  it('원화 거래는 원화 금액을 한 번만 보인다', async () => {
    serve([
      tx({
        type: 'deposit',
        ticker: null,
        name: null,
        amount: { currency: 'krw', amount: '50000' },
        amount_krw: '50000',
        tax: null,
      }),
    ])

    render(<TransactionsPage />)

    expect(await screen.findByText('+ 50,000원')).toBeInTheDocument()
    expect(screen.queryByTestId('tx-amount-krw')).not.toBeInTheDocument()
    expect(screen.getByText('+ ₩ 50K')).toBeInTheDocument()
  })
})

describe('TransactionsPage 종목명', () => {
  it('응답에 종목명이 있으면 종목명을 보인다', async () => {
    serve([tx()])

    render(<TransactionsPage />)

    expect(await screen.findByText('REALTY INCOME')).toBeInTheDocument()
  })

  it('응답에 종목명이 없으면 종목코드를 보인다', async () => {
    serve([tx({ ticker: '005930', name: null })])

    render(<TransactionsPage />)

    expect(await screen.findByText('005930')).toBeInTheDocument()
  })

  it('보유 종목 mock 경로를 부르지 않는다', async () => {
    serve([tx({ name: null })])

    render(<TransactionsPage />)

    await screen.findByText('O')
    const urls = mockedGet.mock.calls.map(([url]) => url)
    expect(urls.some((url) => url.includes('/assets/'))).toBe(false)
    expect(urls.every((url) => url.startsWith('/v1/'))).toBe(true)
  })
})

describe('TransactionsPage API 실패', () => {
  it('API 가 실패하면 오류 토스트와 빈 상태를 보이고 mock 종목명은 보이지 않는다', async () => {
    mockedGet.mockRejectedValue(new Error('Network Error'))

    render(<TransactionsPage />)

    expect(
      await screen.findByText('No matching transactions'),
    ).toBeInTheDocument()
    expect(showToast).toHaveBeenCalledWith({
      message: '거래 내역을 불러오지 못했습니다',
      type: 'error',
    })
    // 예전 mock 보유 종목 목록의 이름이 섞여 보이지 않는다.
    expect(screen.queryByText(/삼성전자|REALTY INCOME/)).not.toBeInTheDocument()
    expect(document.querySelectorAll('.tx-row')).toHaveLength(0)
  })
})
