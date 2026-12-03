import type {
  Account,
  AccountApiResponse,
  AccountApiType,
  AccountOwner,
  AccountSummary,
  AccountSummaryApiResponse,
  AccountType,
  Bank,
} from '../types/account'

export const BANK_LABELS: Record<Bank, string> = {
  hantu: '한국투자증권',
  woori: '우리은행',
}

// 증권사 Open API로 거래내역을 연동하는 금융사. 그 외 금융사(우리은행 등)는
// 연동 대신 납입액을 수기로 입력한다.
const LINKED_BANKS: ReadonlySet<string> = new Set<Bank>(['hantu'])

export function isLinkedBank(bank: string): boolean {
  return LINKED_BANKS.has(bank)
}

// 백엔드 계좌 유형 코드 → 화면 표기. 새 유형이 생기면 여기에만 추가한다.
export const ACCOUNT_TYPE_LABELS: Record<AccountApiType, AccountType> = {
  brokerage: '위탁',
  housing_subscription: '주택청약',
  irp: '퇴직연금(IRP)',
  savings: '예적금',
  pension_savings: '연금저축',
  isa: 'ISA',
}

const DEFAULT_ACCOUNT_TYPE: AccountApiType = 'brokerage'

// 화면 표기 → 백엔드 계좌 유형 코드. 백엔드 코드에 대응하지 않는 표기
// (목 데이터의 '예금' 등)는 기본값인 증권 계좌로 취급한다.
export function toApiAccountType(label: AccountType): AccountApiType {
  const found = (
    Object.entries(ACCOUNT_TYPE_LABELS) as [AccountApiType, AccountType][]
  ).find(([, value]) => value === label)
  return found ? found[0] : DEFAULT_ACCOUNT_TYPE
}

// 백엔드 계좌 응답 → 화면용 계좌 식별 정보. 금액은 fromApiAccountSummary가 채운다.
export function fromApiAccount(api: AccountApiResponse): Account {
  return {
    id: accountKey(api),
    name: api.nickname ?? api.number,
    bank: BANK_LABELS[api.bank] ?? api.bank,
    accountNumber: api.number,
    ownerName: api.owner,
    type:
      ACCOUNT_TYPE_LABELS[api.type] ??
      ACCOUNT_TYPE_LABELS[DEFAULT_ACCOUNT_TYPE],
    owner: api.owner as AccountOwner,
  }
}

// 계좌 목록과 계좌별 요약을 잇는 키. Account.id와 같은 형식이다.
export function accountKey(api: { bank: string; number: string }): string {
  return `${api.bank}-${api.number}`
}

function toNumber(value: string | null): number | null {
  if (value == null) return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

// 백엔드 계좌 요약 → 화면용 요약. 모르는 금액은 null 그대로 둔다.
export function fromApiAccountSummary(
  api: AccountSummaryApiResponse,
): AccountSummary {
  const krwAssets = toNumber(api.krw_assets)
  const netWorth = toNumber(api.net_worth_krw)
  const costBasis = toNumber(api.cost_basis)
  const gain = toNumber(api.unrealized_gain)

  // 해외 비중은 환율 없이 구하도록 원화 환산 합에서 원화 자산을 빼서 얻는다.
  let domesticPct: number | null = null
  let overseasPct: number | null = null
  if (krwAssets != null && netWorth != null && netWorth > 0) {
    domesticPct = (krwAssets / netWorth) * 100
    overseasPct = ((netWorth - krwAssets) / netWorth) * 100
  }

  return {
    balanceKind: api.balance_kind,
    balanceKrw: toNumber(api.balance_krw),
    valuationDate: api.valuation_date,
    heldStocks: api.held_stocks,
    transactions: api.transactions,
    domesticPct,
    overseasPct,
    gainPct:
      gain != null && costBasis != null && costBasis > 0
        ? (gain / costBasis) * 100
        : null,
  }
}

// id는 `${bank}-${number}` 형식이고 number에 하이픈이 포함될 수 있으므로,
// 끝에서 accountNumber 길이만큼 잘라 bank 코드를 복원한다.
export function apiIdentity(account: Account): {
  bank: string
  number: string
} {
  const number = account.accountNumber
  const bank = account.id.slice(0, account.id.length - number.length - 1)
  return { bank, number }
}
