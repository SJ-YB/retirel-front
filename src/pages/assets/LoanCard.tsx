import type { LoanResponse } from '../../types/loan'
import { fmt } from '../../utils/format'
import { daysToMaturity, maturityLabel } from '../../utils/maturity'

/** 자산 화면 부채 탭의 대출 카드. 누르면 수정 모달이 열린다. */
function LoanCard({
  loan,
  onClick,
}: {
  loan: LoanResponse
  onClick: () => void
}) {
  const principal = Number(loan.principal)
  const balance = Number(loan.balance)
  const days = daysToMaturity(loan.maturity_date)
  const overdue = days < 0

  return (
    <div
      className="card"
      role="button"
      tabIndex={0}
      aria-label={`${loan.alias} 수정`}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onClick()
        }
      }}
      style={{
        position: 'relative',
        padding: 18,
        cursor: 'pointer',
        transition: 'all 0.15s ease',
      }}
    >
      <div className="stripe" style={{ background: 'var(--rose)' }} />
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: 8,
        }}
      >
        <div style={{ minWidth: 0 }}>
          <div className="label-caps" style={{ marginBottom: 6 }}>
            대출
          </div>
          <div className="serif" style={{ fontSize: 20, marginBottom: 4 }}>
            {loan.alias}
          </div>
        </div>
        <div
          className="mono"
          style={{
            fontSize: 10,
            letterSpacing: '0.08em',
            padding: '3px 8px',
            borderRadius: 4,
            background: 'rgba(243,139,168,0.14)',
            color: 'var(--rose)',
            flexShrink: 0,
          }}
        >
          연 {loan.interest_rate}%
        </div>
      </div>

      <div
        className="serif num"
        style={{
          fontSize: 22,
          margin: '14px 0 4px',
          letterSpacing: '-0.01em',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        -{fmt.won(balance)}
      </div>
      <div className="mono" style={{ fontSize: 11, color: 'var(--text-3)' }}>
        현재 잔액 · 대출금액 {fmt.won(principal)}
      </div>

      <div className="hr" style={{ margin: '16px 0 12px' }} />
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${loan.started_on ? 3 : 2}, 1fr)`,
          gap: 8,
        }}
      >
        {loan.started_on && (
          <div>
            <div className="label-caps" style={{ fontSize: 9 }}>
              시작일
            </div>
            <div
              className="mono"
              style={{ fontSize: 13, color: 'var(--text-2)' }}
            >
              {fmt.dateYmd(loan.started_on)}
            </div>
          </div>
        )}
        <div>
          <div className="label-caps" style={{ fontSize: 9 }}>
            만기일
          </div>
          <div className="mono" style={{ fontSize: 13, color: 'var(--text)' }}>
            {fmt.dateYmd(loan.maturity_date)}
          </div>
        </div>
        <div>
          <div className="label-caps" style={{ fontSize: 9 }}>
            남은 기간
          </div>
          <div
            className="mono"
            style={{
              fontSize: 13,
              color: overdue ? 'var(--rose)' : 'var(--text-2)',
            }}
          >
            {maturityLabel(days)}
          </div>
        </div>
      </div>
    </div>
  )
}

export default LoanCard
