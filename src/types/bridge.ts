// 백엔드(GET /api/v1/bridge) 응답. 금액은 부동소수 오차를 피하려 문자열로 온다.

export type TaxAccountKind = 'pension_savings' | 'irp' | 'isa'

export type WithdrawalSliceKind =
  | 'non_deducted_principal'
  | 'deferred_retirement'
  | 'deducted_and_gain'
  | 'isa_principal'
  | 'isa_tax_free_gain'
  | 'isa_taxed_gain'
  | 'isa_early_gain'

export type BridgeWarning =
  | 'no_valuation'
  | 'profile_missing'
  | 'deductions_missing'
  | 'isa_opened_on_missing'

// 조각을 언제 쓰는가. bridge: 지금 세금 없이 꺼내 55세 전에 쓴다,
// pension: 55세 이후 연금으로 받는다, isa_termination: ISA 수익(해지해야만 꺼낼
// 수 있어 브릿지에서 뺀다).
export type SliceUse = 'bridge' | 'pension' | 'isa_termination'

export interface WithdrawalSliceResponse {
  kind: WithdrawalSliceKind
  gross: string
  // 지금(55세 전) 꺼낼 때의 세금. 참고용
  tax: string
  net: string
  use: SliceUse
}

export interface AccountBridgeResponse {
  bank: string
  number: string
  nickname: string | null
  owner: string
  kind: TaxAccountKind
  valuation: string
  // 지금 세금 없이 꺼낼 수 있는 금액(브릿지 자금)
  bridge: string
  // 55세 이후 연금으로 받을 세전 금액
  pension: string
  // 해지해야만 꺼낼 수 있는 ISA 수익(세전)
  isa_gain: string
  isa_maturity_date: string | null
  slices: WithdrawalSliceResponse[]
  warnings: BridgeWarning[]
}

export interface BridgeResponse {
  as_of: string
  // 브릿지 가용 자금: 지금 세금 없이 꺼낼 수 있는 금액 합계
  available: string
  // 55세 이후 연금으로 받을 세전 금액 합계
  pension: string
  // 해지해야만 꺼낼 수 있는 ISA 수익 합계(세전). 브릿지 제외
  isa_gain: string
  birth_date: string | null
  age: number | null
  pension_age: number
  pension_eligible_date: string | null
  accounts: AccountBridgeResponse[]
  owners: OwnerPoolResponse[]
}

// 소유자별 비과세 원금(과세제외금액)과 계좌 배분 결과.
export interface OwnerPoolResponse {
  owner: string
  total_contributed: string
  total_deducted: string
  prior_withdrawals: string
  pool: string
  allocated: string
  deductions_entered: boolean
}

// GET/PATCH /api/v1/users/me
export interface UserResponse {
  email: string
  birth_date: string | null
  age: number | null
  pension_eligible_date: string | null
}

// GET/PUT /api/v1/accounts/{bank}/{number}/pension-profile
// 세액공제는 사람 단위라 계좌에는 납입액만 둔다.
export interface ContributionYear {
  year: number
  contributed: string
}

export interface PensionProfileRequest {
  contributions: ContributionYear[]
  prior_withdrawals: string
  deferred_retirement_income: string
  deferred_retirement_tax: string
}

export interface PensionProfileResponse extends PensionProfileRequest {
  total_contributed: string
}

// GET /api/v1/pension-deductions, PUT /api/v1/pension-deductions/{owner}
// 공제확인서의 연금계좌 칸 괄호 안 금액(세액공제 대상금액).
export interface DeductionYear {
  year: number
  deducted: string
}

export interface OwnerDeductionsRequest {
  years: DeductionYear[]
}

export interface OwnerDeductionsResponse {
  owner: string
  entered: boolean
  years: DeductionYear[]
  total_deducted: string
}

// GET/PUT /api/v1/accounts/{bank}/{number}/isa-profile
export interface IsaProfile {
  opened_on: string | null
  low_income: boolean
  principal: string
}
