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
  | 'isa_opened_on_missing'
  | 'termination_required'

export interface WithdrawalSliceResponse {
  kind: WithdrawalSliceKind
  gross: string
  tax: string
  net: string
}

export interface AccountBridgeResponse {
  bank: string
  number: string
  nickname: string | null
  kind: TaxAccountKind
  valuation: string
  gross: string
  tax: string
  net: string
  available_now: boolean
  isa_maturity_date: string | null
  slices: WithdrawalSliceResponse[]
  warnings: BridgeWarning[]
}

export interface BridgeResponse {
  as_of: string
  available_net: string
  available_gross: string
  available_tax: string
  termination_only_net: string
  birth_date: string | null
  age: number | null
  pension_age: number
  pension_eligible_date: string | null
  accounts: AccountBridgeResponse[]
}

// GET/PATCH /api/v1/users/me
export interface UserResponse {
  email: string
  birth_date: string | null
  age: number | null
  pension_eligible_date: string | null
}

// GET/PUT /api/v1/accounts/{bank}/{number}/pension-profile
export interface ContributionYear {
  year: number
  contributed: string
  deducted: string
}

export interface PensionProfileRequest {
  contributions: ContributionYear[]
  prior_withdrawals: string
  deferred_retirement_income: string
  deferred_retirement_tax: string
}

export interface PensionProfileResponse extends PensionProfileRequest {
  non_deducted_principal: string
}

// GET/PUT /api/v1/accounts/{bank}/{number}/isa-profile
export interface IsaProfile {
  opened_on: string | null
  low_income: boolean
  principal: string
}
