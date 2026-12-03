export type Currency = 'KRW' | 'USD'

export type AccountType =
  | '위탁'
  | '중개'
  | '예금'
  | '입출금'
  | '정기예금'
  | '해외주식'
  | '주택청약'
  | '퇴직연금(IRP)'
  | '예적금'
  | '연금저축'
  | 'ISA'

export type AccountOwner = '남편' | '아내' | '공동'

// 계좌 식별 정보. 잔액 등 금액은 계좌별 요약(AccountSummary)에서 따로 받는다.
export interface Account {
  id: string
  name: string
  bank: string
  accountNumber: string
  ownerName: string
  type: AccountType
  owner: AccountOwner
}

// 잔액의 뜻. valuation: 최신 주식 평가액(연동 계좌),
// principal: 입금 − 출금 누계(예적금·주택청약 등 연동하지 않는 계좌).
export type BalanceKind = 'valuation' | 'principal'

// 백엔드(GET /api/v1/accounts/summary)가 반환하는 계좌 하나의 요약.
// 금액은 문자열이고, 모르는 값은 0이 아니라 null이다.
export interface AccountSummaryApiResponse {
  bank: Bank
  number: string
  owner: string
  nickname: string | null
  type: AccountApiType
  balance_kind: BalanceKind
  balance_krw: string | null
  has_valuation: boolean
  valuation_date: string | null
  krw_assets: string | null
  usd_assets: string | null
  net_worth_krw: string | null
  held_stocks: number
  transactions: number
  cost_basis: string | null
  unrealized_gain: string | null
  unpriced_tickers: string[]
  unconverted_transactions: number
}

// 화면용 계좌 요약. 모르는 값은 null로 두고 화면에서 0으로 지어내지 않는다.
export interface AccountSummary {
  balanceKind: BalanceKind
  // 잔액(원). 연동 계좌인데 평가가 없으면 null(평가 전).
  balanceKrw: number | null
  valuationDate: string | null
  heldStocks: number
  transactions: number
  // 평가액 중 국내(원화 표시)·해외(달러 표시) 자산 비중(%). 평가가 없으면 null.
  domesticPct: number | null
  overseasPct: number | null
  // 평가손익률(%) = 평가손익 / 매수원가. 알 수 없으면 null.
  gainPct: number | null
}

export interface CreateAccountRequest {
  name: string
  bank: Bank
  accountNumber?: string
  currency?: Currency
  ownerName: string
  type?: AccountApiType
  owner?: AccountOwner
}

// 백엔드(POST /api/v1/accounts)가 기대하는 계좌 생성 요청 본문.
// 백엔드의 은행 코드. hantu: 한국투자증권, woori: 우리은행.
export type Bank = 'hantu' | 'woori'

// 백엔드의 계좌 유형 코드. brokerage: 증권, housing_subscription: 주택청약,
// irp: 개인형 퇴직연금, savings: 예적금, pension_savings: 연금저축,
// isa: 개인종합자산관리계좌.
export type AccountApiType =
  | 'brokerage'
  | 'housing_subscription'
  | 'irp'
  | 'savings'
  | 'pension_savings'
  | 'isa'

export interface CreateAccountApiRequest {
  number: string
  owner_id: string
  bank: Bank
  nickname?: string
  type?: AccountApiType
}

// 백엔드(PATCH /api/v1/accounts/{bank}/{number})가 기대하는 계좌 수정 요청 본문.
export interface UpdateAccountApiRequest {
  nickname: string | null
  type?: AccountApiType
}

// 백엔드(GET /api/v1/accounts)가 반환하는 계좌 응답 본문.
export interface AccountApiResponse {
  number: string
  owner: string
  bank: Bank
  nickname: string | null
  type: AccountApiType
}

// 증권사 Open API 운영 환경(실전/모의). 백엔드와 동일한 문자열을 사용한다.
export type BrokerageEnvironment = 'real' | 'paper'

// 백엔드(PUT /api/v1/accounts/{bank}/{number}/credentials) 요청 본문.
// 비밀(app_key/app_secret)은 저장 시점에만 전송하며 어디에도 보관하지 않는다.
export interface BrokerageCredentialRequest {
  app_key: string
  app_secret: string
  environment: BrokerageEnvironment
}

// 백엔드(GET /api/v1/accounts/{bank}/{number}/credentials) 응답 본문.
// 비밀은 절대 포함되지 않으며 등록 여부/환경/갱신시각만 노출된다.
export interface CredentialStatusResponse {
  registered: boolean
  environment: BrokerageEnvironment | null
  updated_at: string | null
}
