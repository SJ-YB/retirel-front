import type {
  BridgeWarning,
  SliceUse,
  TaxAccountKind,
  WithdrawalSliceKind,
} from '../../types/bridge'

export const KIND_LABELS: Record<TaxAccountKind, string> = {
  pension_savings: '연금저축',
  irp: 'IRP',
  isa: 'ISA',
}

export const SLICE_LABELS: Record<WithdrawalSliceKind, string> = {
  non_deducted_principal: '세액공제 안 받은 납입금',
  deferred_retirement: '이연퇴직소득',
  deducted_and_gain: '세액공제분 + 운용수익',
  isa_principal: '납입원금',
  isa_tax_free_gain: '수익 · 비과세 한도 내',
  isa_taxed_gain: '수익 · 한도 초과 9.9%',
  isa_early_gain: '수익 · 3년 전 해지 15.4%',
}

export const USE_LABELS: Record<SliceUse, string> = {
  bridge: '브릿지',
  pension: '55세 이후 연금',
  isa_termination: '해지 시에만',
}

export const WARNING_LABELS: Record<BridgeWarning, string> = {
  no_valuation: '평가액이 없습니다',
  profile_missing: '납입 내역 미입력 — 가장 보수적으로 계산했습니다',
  deductions_missing:
    '소유자 공제 내역 미입력 — 전액 공제받은 것으로 계산했습니다',
  isa_opened_on_missing: '가입일 미입력 — 3년 전 해지로 계산했습니다',
}

/** today부터 target까지 남은 기간(년·개월). 이미 지났으면 null. */
export function timeUntil(
  target: string,
  today: string,
): { years: number; months: number } | null {
  // YYYY-MM-DD 문자열은 사전순 비교가 날짜 순서와 같다.
  if (target <= today) return null
  const [ty, tm, td] = target.split('-').map(Number)
  const [y, m, d] = today.split('-').map(Number)
  let months = (ty - y) * 12 + (tm - m)
  if (td < d) months -= 1
  return { years: Math.floor(months / 12), months: months % 12 }
}

export function formatTimeUntil(
  t: { years: number; months: number } | null,
): string {
  if (!t) return '이미 수령 가능'
  if (t.years === 0 && t.months === 0) return '1개월 이내'
  const parts = []
  if (t.years > 0) parts.push(`${t.years}년`)
  if (t.months > 0) parts.push(`${t.months}개월`)
  return parts.join(' ')
}
