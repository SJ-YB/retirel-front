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
import { sharedGet } from './sharedGet'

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

// 사용자가 계좌 상세에서 채워야 정확해지는 경고.
const NEEDS_INPUT = new Set<BridgeWarning>([
  'no_valuation',
  'profile_missing',
  'isa_opened_on_missing',
])

/**
 * 브릿지 가용 자금: 55세(연금 수령 가능) 전에 세금 없이 꺼낼 수 있는 돈. 연금저축의
 * 비과세 원금과 ISA 납입원금이다. 꺼낼 때 세금을 내야 하는 연금계좌 몫(IRP는
 * 전액)은 55세 이후 연금으로 받는다고 보고 세전 금액을 따로 보여준다. ISA 수익은
 * 해지해야만 꺼낼 수 있어 뺀다. 조기 은퇴(FIRE) 시점을 가늠하는 용도라 보수적으로
 * 계산된 값이다.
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
      const { data } = await sharedGet<BridgeResponse>('/v1/bridge')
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
  const hasPension = bridge != null && Number(bridge.pension) > 0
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
            BEFORE 55 · 세금 없이 꺼낼 수 있는 돈
          </div>
        </div>
        {bridge && (
          <div style={{ textAlign: isMobile ? 'left' : 'right', minWidth: 0 }}>
            <Tooltip title="연금저축의 세액공제 안 받은 납입금과 ISA 납입원금. 꺼낼 때 세금을 내야 하는 몫은 55세 이후 연금으로 받습니다">
              <div
                className="serif num"
                style={{
                  fontSize: isMobile ? 'clamp(22px, 8vw, 28px)' : 28,
                  lineHeight: 1.2,
                }}
                data-testid="bridge-available"
              >
                {fmt.won(Number(bridge.available))}
              </div>
            </Tooltip>
            {Number(bridge.isa_gain) > 0 && (
              <div
                className="mono"
                style={{ fontSize: 11, color: 'var(--text-2)' }}
                data-testid="bridge-isa-gain"
              >
                ISA 수익 {fmt.won(Number(bridge.isa_gain))} 제외 · 해지 시에만
              </div>
            )}
          </div>
        )}
      </div>

      {bridge && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: isMobile || !hasPension ? '1fr' : 'auto auto',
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
          {hasPension && (
            <div>
              <div className="label-caps" style={{ marginBottom: 4 }}>
                {bridge.pension_age}세 이후 연금 · 세전
              </div>
              <div className="mono" data-testid="bridge-pension">
                {fmt.won(Number(bridge.pension))}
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
            계좌별 내역은 계좌 탭의 계좌 상세에서 →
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
