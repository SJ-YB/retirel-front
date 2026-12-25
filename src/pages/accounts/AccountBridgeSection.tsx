import { useCallback, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Button, Typography } from 'antd'

import { apiClient } from '../../api'
import type {
  AccountBridgeResponse,
  BridgeResponse,
  OwnerPoolResponse,
} from '../../types/bridge'
import { fmt } from '../../utils/format'
import { SLICE_LABELS, USE_LABELS, WARNING_LABELS } from '../dashboard/bridge'
import PensionDeductionModal from '../dashboard/PensionDeductionModal'

interface AccountBridgeSectionProps {
  bank: string
  number: string
  // 값이 바뀌면 다시 불러온다. 같은 모달의 납입·과세 정보를 저장했을 때 쓴다.
  refreshKey?: number
}

const ROW_STYLE = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'baseline',
  gap: 12,
  fontSize: 12,
} as const

function Amount({ children }: { children: ReactNode }) {
  return (
    <span className="mono" style={{ whiteSpace: 'nowrap' }}>
      {children}
    </span>
  )
}

function OwnerPool({
  pool,
  onEdit,
}: {
  pool: OwnerPoolResponse
  onEdit: () => void
}) {
  return (
    <div
      data-testid="account-bridge-owner"
      style={{
        display: 'grid',
        gap: 6,
        padding: '10px 12px',
        border: '1px dashed var(--border)',
        borderRadius: 'var(--radius-sm)',
        fontSize: 12,
      }}
    >
      <div style={ROW_STYLE}>
        <span>
          <b>{pool.owner}</b>의 비과세 원금
        </span>
        <Amount>{fmt.won(Number(pool.pool))}</Amount>
      </div>
      <div className="muted" style={{ fontSize: 11 }}>
        납입 {fmt.won(Number(pool.total_contributed))} − 세액공제{' '}
        {fmt.won(Number(pool.total_deducted))}
        {Number(pool.prior_withdrawals) > 0 &&
          ` − 인출 ${fmt.won(Number(pool.prior_withdrawals))}`}
        . 세액공제는 사람 단위라 이 사람의 연금계좌 전체에 함께 적용됩니다.
      </div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          flexWrap: 'wrap',
        }}
      >
        {pool.deductions_entered ? (
          <span />
        ) : (
          <span style={{ color: 'var(--bad)' }}>공제 내역 미입력</span>
        )}
        <Button size="small" onClick={onEdit}>
          {pool.deductions_entered ? '공제 내역 수정' : '공제 내역 입력'}
        </Button>
      </div>
    </div>
  )
}

function Breakdown({ account }: { account: AccountBridgeResponse }) {
  const pension = Number(account.pension)
  const isaGain = Number(account.isa_gain)
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <div>
        <div className="label-caps" style={{ marginBottom: 4 }}>
          55세 전 · 세금 없이 꺼낼 수 있는 돈
        </div>
        <div
          className="serif num"
          style={{ fontSize: 24 }}
          data-testid="account-bridge-amount"
        >
          {fmt.won(Number(account.bridge))}
        </div>
        <div className="mono muted" style={{ fontSize: 11 }}>
          평가 {fmt.won(Number(account.valuation))}
          {pension > 0 && ` · 55세 이후 연금 ${fmt.won(pension)}`}
          {isaGain > 0 && ` · 해지 시 수익 ${fmt.won(isaGain)}`}
        </div>
      </div>

      {account.kind === 'irp' && (
        <div className="muted" style={{ fontSize: 12 }}>
          일부 인출이 안 되고 해지하면 세금 내는 몫도 함께 빠지므로, 전액 55세
          이후 연금으로 봅니다.
        </div>
      )}

      {account.slices.length > 0 && (
        <div style={{ display: 'grid', gap: 4 }}>
          {account.slices.map((s) => (
            <div key={s.kind} style={{ ...ROW_STYLE, color: 'var(--text-2)' }}>
              <span style={{ minWidth: 0 }}>
                {SLICE_LABELS[s.kind]} · {USE_LABELS[s.use]}
              </span>
              <Amount>
                {fmt.won(Number(s.gross))}
                {/* ISA 수익만 지금 해지할 때의 세금을 보여준다. 연금 몫은 55세 이후 연금소득세로 낸다. */}
                {s.use === 'isa_termination' &&
                  Number(s.tax) > 0 &&
                  ` − 세금 ${fmt.won(Number(s.tax))}`}
              </Amount>
            </div>
          ))}
        </div>
      )}

      {account.isa_maturity_date && (
        <div className="muted" style={{ fontSize: 12 }}>
          의무가입기간 만료 {fmt.dateYmd(account.isa_maturity_date)}
        </div>
      )}
      {account.warnings.map((w) => (
        <div key={w} style={{ fontSize: 12, color: 'var(--bad)' }}>
          ⚠ {WARNING_LABELS[w]}
        </div>
      ))}
    </div>
  )
}

/**
 * 계좌 상세의 브릿지 내역: 이 계좌의 평가액 중 55세 전에 세금 없이 꺼낼 수 있는
 * 몫(브릿지)과 55세 이후 연금으로 받을 몫, 해지해야만 꺼낼 수 있는 ISA 수익.
 * 홈 화면에는 합계만 두고 계좌별 내역은 여기서 본다.
 * 계좌 단위 API가 없어 GET /v1/bridge 응답에서 이 계좌를 찾는다.
 */
function AccountBridgeSection({
  bank,
  number,
  refreshKey = 0,
}: AccountBridgeSectionProps) {
  const [bridge, setBridge] = useState<BridgeResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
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
  }, [load, refreshKey])

  const account =
    bridge?.accounts.find((a) => a.bank === bank && a.number === number) ?? null
  const pool =
    account && account.kind !== 'isa'
      ? (bridge?.owners.find((o) => o.owner === account.owner) ?? null)
      : null

  let body: ReactNode
  if (account) {
    body = (
      <div style={{ display: 'grid', gap: 12 }}>
        <Breakdown account={account} />
        {pool && (
          <OwnerPool pool={pool} onEdit={() => setDeductionOwner(pool.owner)} />
        )}
        <div className="muted" style={{ fontSize: 11 }}>
          평가액은 최신 주식 평가액이며 예수금은 포함하지 않습니다. 세율은 현행
          세법 기준 근사값입니다.
        </div>
      </div>
    )
  } else {
    body = (
      <div className="muted" style={{ fontSize: 12 }}>
        {loading
          ? '불러오는 중…'
          : failed
            ? '브릿지 내역을 불러오지 못했습니다'
            : '브릿지 계산 대상이 아닙니다. 계좌 유형을 바꿨다면 저장 후 다시 열어주세요.'}
      </div>
    )
  }

  return (
    <div aria-label="계좌 브릿지 내역">
      <Typography.Title level={5} style={{ marginTop: 0 }}>
        브릿지 · 55세 전 인출
      </Typography.Title>
      {body}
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

export default AccountBridgeSection
