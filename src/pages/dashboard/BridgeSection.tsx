import { useCallback, useEffect, useState } from 'react'
import { Button, Input, Tooltip } from 'antd'
import dayjs from 'dayjs'
import { Link } from 'react-router-dom'

import { apiClient } from '../../api'
import { useUiStore } from '../../stores'
import type { BridgeResponse, BridgeWarning } from '../../types/bridge'
import { fmt } from '../../utils/format'
import { formatTimeUntil, timeUntil } from './bridge'
import PensionDeductionModal from './PensionDeductionModal'

interface BridgeSectionProps {
  isMobile: boolean
}

function BirthDateEditor({
  initial,
  onSaved,
}: {
  initial: string | null
  onSaved: () => void
}) {
  const { showToast } = useUiStore()
  const [value, setValue] = useState(initial ?? '')
  const [saving, setSaving] = useState(false)

  const save = async () => {
    if (!value) return
    setSaving(true)
    try {
      await apiClient.patch('/v1/users/me', { birth_date: value })
      showToast({ message: '생년월일을 저장했습니다', type: 'success' })
      onSaved()
    } catch {
      showToast({ message: '생년월일을 저장하지 못했습니다', type: 'error' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
      <Input
        type="date"
        aria-label="생년월일"
        value={value}
        max={dayjs().format('YYYY-MM-DD')}
        onChange={(e) => setValue(e.target.value)}
        style={{ width: 160 }}
      />
      <Button onClick={save} loading={saving} disabled={!value}>
        저장
      </Button>
    </div>
  )
}

// 사용자가 계좌 상세에서 채워야 정확해지는 경고. 해지 필요(termination_required)는
// 입력으로 바뀌지 않는 성격이라 뺀다.
const NEEDS_INPUT = new Set<BridgeWarning>([
  'no_valuation',
  'profile_missing',
  'isa_opened_on_missing',
])

/**
 * 브릿지 가용 자금: 55세(연금 수령 가능) 전에 연금저축·ISA를 지금 꺼내면 세금을
 * 떼고 얼마가 남는지. 조기 은퇴(FIRE) 시점을 가늠하는 용도라 보수적으로 계산된
 * 값이다. IRP는 해지해야 꺼낼 수 있어 합계에서 빼고 참고로만 보여준다.
 *
 * 홈에는 대표 숫자만 둔다. 계좌별 세금 내역과 소유자별 비과세 원금은 계좌 탭의
 * 계좌 상세(AccountBridgeSection)에서 본다.
 */
function BridgeSection({ isMobile }: BridgeSectionProps) {
  const [bridge, setBridge] = useState<BridgeResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [editingBirth, setEditingBirth] = useState(false)
  const [deductionOwner, setDeductionOwner] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setFailed(false)
    try {
      const { data } = await apiClient.get<BridgeResponse>('/v1/bridge')
      setBridge(data ?? null)
    } catch {
      setBridge(null)
      setFailed(true)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const remaining =
    bridge?.pension_eligible_date != null
      ? timeUntil(bridge.pension_eligible_date, bridge.as_of)
      : null
  const hasTerminationOnly =
    bridge?.accounts.some((a) => !a.available_now) ?? false
  const missingDeductions =
    bridge?.owners.filter((o) => !o.deductions_entered) ?? []
  const needsInput =
    bridge?.accounts.filter((a) => a.warnings.some((w) => NEEDS_INPUT.has(w)))
      .length ?? 0

  return (
    <div
      className="card"
      style={{ padding: isMobile ? 16 : 20 }}
      aria-label="브릿지 가용 자금"
    >
      <div
        style={{
          display: 'flex',
          flexDirection: isMobile ? 'column' : 'row',
          justifyContent: 'space-between',
          alignItems: isMobile ? 'stretch' : 'flex-start',
          gap: isMobile ? 8 : 16,
        }}
      >
        <div>
          <div className="serif" style={{ fontSize: 18 }}>
            브릿지 가용 자금
          </div>
          <div className="label-caps" style={{ marginTop: 4 }}>
            BEFORE 55 · 지금 꺼낼 때 세후
          </div>
        </div>
        {bridge && (
          <div style={{ textAlign: isMobile ? 'left' : 'right', minWidth: 0 }}>
            <Tooltip title="연금저축·ISA를 오늘 모두 인출(해지)할 때 세금을 뗀 금액">
              <div
                className="serif num"
                style={{
                  fontSize: isMobile ? 'clamp(22px, 8vw, 28px)' : 28,
                  lineHeight: 1.2,
                }}
                data-testid="bridge-available"
              >
                {fmt.won(Number(bridge.available_net))}
              </div>
            </Tooltip>
            <div
              className="mono"
              style={{ fontSize: 11, color: 'var(--text-2)' }}
            >
              세전 {fmt.won(Number(bridge.available_gross))} · 세금{' '}
              {fmt.won(Number(bridge.available_tax))}
            </div>
          </div>
        )}
      </div>

      {bridge && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns:
              isMobile || !hasTerminationOnly ? '1fr' : 'auto auto',
            justifyContent: 'start',
            columnGap: 32,
            rowGap: 12,
            marginTop: 14,
            fontSize: 13,
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div className="label-caps" style={{ marginBottom: 4 }}>
              연금 수령 가능일 (만 {bridge.pension_age}세)
            </div>
            {bridge.pension_eligible_date && !editingBirth ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0 6px' }}>
                <span className="mono">
                  {fmt.dateYmd(bridge.pension_eligible_date)}
                </span>
                <span className="muted" data-testid="bridge-remaining">
                  · {formatTimeUntil(remaining)} 남음
                </span>
                <Button
                  type="link"
                  size="small"
                  style={{ padding: 0, height: 'auto' }}
                  onClick={() => setEditingBirth(true)}
                >
                  생년월일 수정
                </Button>
              </div>
            ) : (
              <BirthDateEditor
                initial={bridge.birth_date}
                onSaved={() => {
                  setEditingBirth(false)
                  load()
                }}
              />
            )}
          </div>
          {hasTerminationOnly && (
            <div>
              <div className="label-caps" style={{ marginBottom: 4 }}>
                IRP 해지 시 · 합계 제외
              </div>
              <div className="mono" data-testid="bridge-termination">
                {fmt.won(Number(bridge.termination_only_net))}
              </div>
            </div>
          )}
        </div>
      )}

      {bridge && (missingDeductions.length > 0 || needsInput > 0) && (
        <div
          data-testid="bridge-alerts"
          style={{
            display: 'grid',
            gap: 6,
            marginTop: 14,
            fontSize: 12,
            color: 'var(--bad)',
          }}
        >
          {missingDeductions.map((o) => (
            <div
              key={o.owner}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
              <span>⚠ {o.owner} 세액공제 내역 미입력</span>
              <Button size="small" onClick={() => setDeductionOwner(o.owner)}>
                입력
              </Button>
            </div>
          ))}
          {needsInput > 0 && (
            <div>⚠ 납입·과세 정보 입력이 필요한 계좌 {needsInput}개</div>
          )}
        </div>
      )}

      {bridge && bridge.accounts.length > 0 && (
        <div style={{ marginTop: 14, fontSize: 12 }}>
          <Link to="/accounts" style={{ color: 'var(--accent-hi)' }}>
            계좌별 세금 내역은 계좌 탭의 계좌 상세에서 →
          </Link>
        </div>
      )}

      {!bridge && (
        <div className="muted" style={{ fontSize: 13, marginTop: 14 }}>
          {loading
            ? '불러오는 중…'
            : failed
              ? '브릿지 가용 자금을 불러오지 못했습니다'
              : ''}
        </div>
      )}
      {bridge && bridge.accounts.length === 0 && (
        <div className="muted" style={{ fontSize: 13, marginTop: 14 }}>
          연금저축·IRP·ISA 계좌가 없습니다. 계좌 화면에서 계좌 유형을
          지정하세요.
        </div>
      )}
      <PensionDeductionModal
        owner={deductionOwner}
        onClose={() => setDeductionOwner(null)}
        onSaved={() => {
          setDeductionOwner(null)
          load()
        }}
      />
    </div>
  )
}

export default BridgeSection
