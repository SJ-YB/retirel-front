import { useCallback, useEffect, useState } from 'react'
import { Button, Input, Tooltip } from 'antd'
import dayjs from 'dayjs'

import { apiClient } from '../../api'
import { useUiStore } from '../../stores'
import type {
  AccountBridgeResponse,
  BridgeResponse,
  OwnerPoolResponse,
} from '../../types/bridge'
import { fmt } from '../../utils/format'
import {
  KIND_LABELS,
  SLICE_LABELS,
  WARNING_LABELS,
  formatTimeUntil,
  timeUntil,
} from './bridge'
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

function OwnerPoolRow({
  pool,
  onEdit,
}: {
  pool: OwnerPoolResponse
  onEdit: () => void
}) {
  return (
    <div
      data-testid={`bridge-owner-${pool.owner}`}
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
        flexWrap: 'wrap',
        fontSize: 12,
        color: 'var(--text-2)',
      }}
    >
      <div>
        <b style={{ color: 'var(--text)' }}>{pool.owner}</b> · 비과세 원금{' '}
        <span className="mono" style={{ color: 'var(--text)' }}>
          {fmt.won(Number(pool.pool))}
        </span>{' '}
        <span className="mono">
          (납입 {fmt.won(Number(pool.total_contributed))} − 공제{' '}
          {fmt.won(Number(pool.total_deducted))}
          {Number(pool.prior_withdrawals) > 0 &&
            ` − 인출 ${fmt.won(Number(pool.prior_withdrawals))}`}
          )
        </span>
        {!pool.deductions_entered && (
          <span style={{ color: 'var(--bad)', marginLeft: 6 }}>
            공제 내역 미입력
          </span>
        )}
      </div>
      <Button size="small" onClick={onEdit}>
        {pool.deductions_entered ? '공제 내역 수정' : '공제 내역 입력'}
      </Button>
    </div>
  )
}

function AccountRow({ account }: { account: AccountBridgeResponse }) {
  const name = account.nickname ?? account.number
  return (
    <div
      data-testid={`bridge-account-${account.number}`}
      style={{
        border: '1px solid var(--border)',
        borderRadius: 'var(--radius-sm)',
        padding: '10px 12px',
        opacity: account.available_now ? 1 : 0.75,
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          gap: 8,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ fontSize: 13 }}>
          <span className="label-caps" style={{ marginRight: 6 }}>
            {KIND_LABELS[account.kind]}
          </span>
          {name}
        </div>
        <div style={{ textAlign: 'right' }}>
          <div className="mono" style={{ fontSize: 15 }}>
            {fmt.won(Number(account.net))}
          </div>
          <div className="mono muted" style={{ fontSize: 11 }}>
            평가 {fmt.won(Number(account.valuation))} · 세금{' '}
            {fmt.won(Number(account.tax))}
          </div>
        </div>
      </div>
      {account.slices.length > 0 && (
        <div style={{ marginTop: 6, display: 'grid', gap: 2 }}>
          {account.slices.map((s) => (
            <div
              key={s.kind}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: 11,
                color: 'var(--text-2)',
              }}
            >
              <span>{SLICE_LABELS[s.kind]}</span>
              <span className="mono">
                {fmt.won(Number(s.gross))}
                {Number(s.tax) > 0 && ` − ${fmt.won(Number(s.tax))}`}
              </span>
            </div>
          ))}
        </div>
      )}
      {account.isa_maturity_date && (
        <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>
          의무가입기간 만료 {fmt.dateYmd(account.isa_maturity_date)}
        </div>
      )}
      {account.warnings.map((w) => (
        <div
          key={w}
          style={{ fontSize: 11, marginTop: 4, color: 'var(--bad)' }}
        >
          ⚠ {WARNING_LABELS[w]}
        </div>
      ))}
    </div>
  )
}

/**
 * 브릿지 가용 자금: 55세(연금 수령 가능) 전에 연금저축·ISA를 지금 꺼내면 세금을
 * 떼고 얼마가 남는지. 조기 은퇴(FIRE) 시점을 가늠하는 용도라 보수적으로 계산된
 * 값이다. IRP는 해지해야 꺼낼 수 있어 합계에서 빼고 참고로만 보여준다.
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
  const available = bridge?.accounts.filter((a) => a.available_now) ?? []
  const terminationOnly = bridge?.accounts.filter((a) => !a.available_now) ?? []

  return (
    <div className="card" style={{ padding: 20 }} aria-label="브릿지 가용 자금">
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          marginBottom: 14,
          flexWrap: 'wrap',
          gap: 10,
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
          <div style={{ textAlign: 'right' }}>
            <Tooltip title="연금저축·ISA를 오늘 모두 인출(해지)할 때 세금을 뗀 금액">
              <div className="label-caps" style={{ marginBottom: 4 }}>
                세후 가용액
              </div>
            </Tooltip>
            <div
              className="serif num"
              style={{ fontSize: 26 }}
              data-testid="bridge-available"
            >
              {fmt.won(Number(bridge.available_net))}
            </div>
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
            display: 'flex',
            gap: isMobile ? 12 : 32,
            flexWrap: 'wrap',
            marginBottom: 14,
            fontSize: 13,
          }}
        >
          <div>
            <div className="label-caps" style={{ marginBottom: 4 }}>
              연금 수령 가능일 (만 {bridge.pension_age}세)
            </div>
            {bridge.pension_eligible_date && !editingBirth ? (
              <div>
                <span className="mono">
                  {fmt.dateYmd(bridge.pension_eligible_date)}
                </span>{' '}
                <span className="muted" data-testid="bridge-remaining">
                  · {formatTimeUntil(remaining)} 남음
                </span>{' '}
                <Button
                  type="link"
                  size="small"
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
          {terminationOnly.length > 0 && (
            <div>
              <div className="label-caps" style={{ marginBottom: 4 }}>
                IRP 해지 시 (참고 · 합계 제외)
              </div>
              <div className="mono" data-testid="bridge-termination">
                {fmt.won(Number(bridge.termination_only_net))}
              </div>
            </div>
          )}
        </div>
      )}

      {bridge && bridge.owners.length > 0 && (
        <div
          style={{
            display: 'grid',
            gap: 6,
            marginBottom: 12,
            padding: '10px 12px',
            border: '1px dashed var(--border)',
            borderRadius: 'var(--radius-sm)',
          }}
        >
          <div className="label-caps">
            연금계좌 비과세 원금 · 사람 단위 (납입 − 세액공제)
          </div>
          {bridge.owners.map((pool) => (
            <OwnerPoolRow
              key={pool.owner}
              pool={pool}
              onEdit={() => setDeductionOwner(pool.owner)}
            />
          ))}
        </div>
      )}

      {bridge && bridge.accounts.length > 0 && (
        <div
          className="grid"
          style={{
            gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, 1fr)',
            gap: isMobile ? 8 : 12,
          }}
        >
          {[...available, ...terminationOnly].map((a) => (
            <AccountRow key={`${a.bank}-${a.number}`} account={a} />
          ))}
        </div>
      )}

      {!bridge && (
        <div className="muted" style={{ fontSize: 13 }}>
          {loading
            ? '불러오는 중…'
            : failed
              ? '브릿지 가용 자금을 불러오지 못했습니다'
              : ''}
        </div>
      )}
      {bridge && bridge.accounts.length === 0 && (
        <div className="muted" style={{ fontSize: 13 }}>
          연금저축·IRP·ISA 계좌가 없습니다. 계좌 화면에서 계좌 유형을
          지정하세요.
        </div>
      )}
      {bridge && bridge.accounts.length > 0 && (
        <div className="muted" style={{ fontSize: 11, marginTop: 12 }}>
          평가액은 최신 주식 평가액이며 예수금은 포함하지 않습니다. 세율은 현행
          세법 기준 근사값입니다.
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
