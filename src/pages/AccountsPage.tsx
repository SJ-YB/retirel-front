import { useCallback, useEffect, useMemo, useState } from 'react'
import axios from 'axios'

import { apiClient } from '../api'
import { useUiStore } from '../stores'
import type {
  Account,
  AccountApiResponse,
  AccountSummary,
  AccountSummaryApiResponse,
  CreateAccountApiRequest,
  CreateAccountRequest,
  UpdateAccountApiRequest,
} from '../types/account'
import { useIsMobile } from '../hooks/useIsMobile'
import { fmt } from '../utils/format'
import {
  accountKey,
  apiIdentity,
  fromApiAccount,
  fromApiAccountSummary,
} from '../utils/account'
import PageHeader from '../components/ui/PageHeader'
import Icon from '../components/ui/Icon'
import AccountFormModal from './accounts/AccountFormModal'

// 열려 있는 모달. account가 null이면 등록, 있으면 그 계좌의 수정.
type ModalState = { account: Account | null }

function SumItem({
  label,
  value,
  accent,
}: {
  label: string
  value: string | number
  accent?: boolean
}) {
  return (
    <div>
      <div className="label-caps" style={{ marginBottom: 6 }}>
        {label}
      </div>
      <div
        className="serif num"
        style={{
          fontSize: 20,
          color: accent ? 'var(--accent)' : 'var(--text)',
        }}
      >
        {value}
      </div>
    </div>
  )
}

// 비중(%)을 정수로 보인다. 모르면 —.
function sharePct(n: number | null): string {
  return n == null ? '—' : `${Math.round(n)}%`
}

// 카드 잔액 아래 한 줄. 연동 계좌는 보유 종목 수와 평가손익률,
// 연동하지 않는 계좌는 잔액이 납입원금임을 알린다.
function SummaryLine({ summary }: { summary: AccountSummary | undefined }) {
  if (!summary) return <>—</>
  if (summary.balanceKind === 'principal') return <>납입원금</>
  const { gainPct } = summary
  return (
    <>
      {summary.heldStocks}종목 · 평가손익률{' '}
      {gainPct == null ? (
        '—'
      ) : (
        <span className={gainPct >= 0 ? 'pos' : 'neg'}>{fmt.pct(gainPct)}</span>
      )}
    </>
  )
}

function AccountCard({
  account,
  summary,
  onClick,
}: {
  account: Account
  // 요약을 아직 못 받았거나 받지 못하면 undefined. 금액을 지어내지 않고 —로 둔다.
  summary: AccountSummary | undefined
  onClick: () => void
}) {
  return (
    <div
      className="card"
      role="button"
      tabIndex={0}
      data-testid={`account-card-${account.id}`}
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
      <div className="stripe" style={{ background: 'var(--accent)' }} />
      <div>
        <div className="label-caps" style={{ marginBottom: 6 }}>
          {account.bank} · {account.type}
        </div>
        <div className="serif" style={{ fontSize: 20, marginBottom: 4 }}>
          {account.name}
        </div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 12,
            color: 'var(--text-2)',
          }}
        >
          <Icon name="user" size={12} /> {account.owner}
        </div>
      </div>

      <div
        className="serif num"
        data-testid="account-balance"
        style={{
          fontSize: 22,
          margin: '14px 0 4px',
          letterSpacing: '-0.01em',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          color:
            summary && summary.balanceKrw == null ? 'var(--text-3)' : undefined,
        }}
      >
        {!summary
          ? '—'
          : summary.balanceKrw == null
            ? '평가 전'
            : fmt.won(summary.balanceKrw)}
      </div>
      <div
        className="mono"
        data-testid="account-summary-line"
        style={{ fontSize: 11, color: 'var(--text-3)' }}
      >
        <SummaryLine summary={summary} />
      </div>

      <div className="hr" style={{ margin: '16px 0 12px' }} />
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: 8,
        }}
      >
        <div>
          <div className="label-caps" style={{ fontSize: 9 }}>
            국내
          </div>
          <div
            className="mono"
            data-testid="account-domestic"
            style={{ fontSize: 13, color: 'var(--text)' }}
          >
            {sharePct(summary?.domesticPct ?? null)}
          </div>
        </div>
        <div>
          <div className="label-caps" style={{ fontSize: 9 }}>
            해외
          </div>
          <div
            className="mono"
            data-testid="account-overseas"
            style={{ fontSize: 13, color: 'var(--text-2)' }}
          >
            {sharePct(summary?.overseasPct ?? null)}
          </div>
        </div>
        <div>
          <div className="label-caps" style={{ fontSize: 9 }}>
            거래
          </div>
          <div
            className="mono"
            data-testid="account-transactions"
            style={{ fontSize: 13, color: 'var(--text-2)' }}
          >
            {summary ? summary.transactions : '—'}
          </div>
        </div>
      </div>
    </div>
  )
}

function AccountsPage() {
  const isMobile = useIsMobile()
  const [accounts, setAccounts] = useState<Account[]>([])
  // 계좌별 요약(키: accountKey). 받지 못했으면 null이고 금액은 —로 보인다.
  const [summaries, setSummaries] = useState<Map<
    string,
    AccountSummary
  > | null>(null)
  const [loading, setLoading] = useState(false)
  const [modal, setModal] = useState<ModalState | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const { showToast } = useUiStore()

  const fetchAccounts = useCallback(async () => {
    setLoading(true)
    // 계좌 목록(식별 정보)과 계좌별 요약(금액)을 함께 부른다. 요약이 실패해도
    // 카드는 보이되 금액은 지어내지 않는다.
    const [listResult, summaryResult] = await Promise.allSettled([
      apiClient.get<AccountApiResponse[]>('/v1/accounts'),
      apiClient.get<AccountSummaryApiResponse[]>('/v1/accounts/summary'),
    ])
    if (listResult.status === 'fulfilled') {
      const { data } = listResult.value
      setAccounts(Array.isArray(data) ? data.map(fromApiAccount) : [])
    } else {
      showToast({ message: '계좌 목록을 불러오지 못했습니다', type: 'error' })
    }
    if (summaryResult.status === 'fulfilled') {
      const { data } = summaryResult.value
      setSummaries(
        new Map(
          (Array.isArray(data) ? data : []).map((row) => [
            accountKey(row),
            fromApiAccountSummary(row),
          ]),
        ),
      )
    } else {
      setSummaries(null)
      showToast({ message: '계좌 잔액을 불러오지 못했습니다', type: 'error' })
    }
    setLoading(false)
  }, [showToast])

  useEffect(() => {
    fetchAccounts()
  }, [fetchAccounts])

  const totals = useMemo(() => {
    // 잔액을 아는 계좌만 더한다(평가 전 계좌는 0으로 치지 않고 뺀다).
    // 요약을 받지 못했으면 합계도 모른다.
    const totalKrw =
      summaries == null
        ? null
        : accounts.reduce(
            (sum, a) => sum + (summaries.get(a.id)?.balanceKrw ?? 0),
            0,
          )
    const owners = new Set(accounts.map((a) => a.owner))
    return { totalKrw, ownerCount: owners.size }
  }, [accounts, summaries])

  const editingAccount = modal?.account ?? null

  const handleCreate = () => {
    setModal({ account: null })
  }

  const handleEdit = (account: Account) => {
    setModal({ account })
  }

  const handleClose = () => {
    setModal(null)
  }

  const handleSubmit = async (values: CreateAccountRequest) => {
    setSubmitting(true)
    try {
      if (editingAccount) {
        const { bank, number } = apiIdentity(editingAccount)
        const payload: UpdateAccountApiRequest = {
          nickname: values.name,
          type: values.type,
        }
        await apiClient.patch(
          `/v1/accounts/${encodeURIComponent(bank)}/${encodeURIComponent(number)}`,
          payload,
        )
        showToast({ message: '계좌가 수정되었습니다', type: 'success' })
      } else {
        const payload: CreateAccountApiRequest = {
          number: values.accountNumber ?? '',
          owner_id: values.ownerName,
          bank: values.bank,
          nickname: values.name,
          type: values.type ?? 'brokerage',
        }
        await apiClient.post('/v1/accounts', payload)
        showToast({ message: '계좌가 등록되었습니다', type: 'success' })
      }
      handleClose()
      await fetchAccounts()
    } catch (err) {
      const status = axios.isAxiosError(err) ? err.response?.status : undefined
      showToast({
        message:
          status === 409
            ? '이미 등록된 계좌입니다'
            : '요청 처리에 실패했습니다',
        type: 'error',
      })
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async () => {
    if (!editingAccount) return
    setDeleting(true)
    try {
      const { bank, number } = apiIdentity(editingAccount)
      await apiClient.delete(
        `/v1/accounts/${encodeURIComponent(bank)}/${encodeURIComponent(number)}`,
      )
      showToast({ message: '계좌가 삭제되었습니다', type: 'success' })
      handleClose()
      await fetchAccounts()
    } catch {
      showToast({ message: '계좌 삭제에 실패했습니다', type: 'error' })
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      <PageHeader
        title="Accounts"
        meta={`${accounts.length} accounts · ${totals.ownerCount} owners`}
        right={
          !isMobile ? (
            <>
              <button className="btn" type="button">
                <Icon name="export" size={14} /> Export
              </button>
              <button
                className="btn primary"
                type="button"
                onClick={handleCreate}
              >
                <Icon name="plus" size={14} /> New Account
              </button>
            </>
          ) : undefined
        }
      />

      {isMobile && (
        <div style={{ display: 'flex', gap: 8, padding: '0 18px 12px' }}>
          <button
            className="btn"
            style={{ flex: 1, justifyContent: 'center' }}
            type="button"
          >
            <Icon name="export" size={12} /> Export
          </button>
          <button
            className="btn primary"
            style={{ flex: 1, justifyContent: 'center' }}
            type="button"
            onClick={handleCreate}
          >
            <Icon name="plus" size={12} /> New Account
          </button>
        </div>
      )}

      <div
        style={{
          padding: isMobile ? '0 18px 100px' : '0 28px 32px',
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}
      >
        {/* Summary bar */}
        <div
          className="card"
          style={{
            padding: 18,
            display: 'flex',
            gap: isMobile ? 20 : 48,
            flexWrap: 'wrap',
          }}
        >
          <SumItem
            label="TOTAL ASSETS"
            value={
              totals.totalKrw == null ? '—' : fmt.krwShort(totals.totalKrw)
            }
            accent
          />
        </div>

        {loading && accounts.length === 0 ? (
          <div
            className="card"
            style={{ padding: 40, textAlign: 'center', color: 'var(--text-3)' }}
          >
            계좌 목록을 불러오는 중...
          </div>
        ) : accounts.length === 0 ? (
          <div
            className="card"
            style={{ padding: 40, textAlign: 'center', color: 'var(--text-3)' }}
          >
            등록된 계좌가 없습니다
          </div>
        ) : (
          <div
            className="grid"
            style={{
              gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)',
              gap: 16,
            }}
          >
            {accounts.map((acc) => (
              <AccountCard
                key={acc.id}
                account={acc}
                summary={summaries?.get(acc.id)}
                onClick={() => handleEdit(acc)}
              />
            ))}
          </div>
        )}
      </div>

      <AccountFormModal
        open={modal !== null}
        account={editingAccount}
        onClose={handleClose}
        onSubmit={handleSubmit}
        onDelete={handleDelete}
        loading={submitting}
        deleting={deleting}
      />
    </>
  )
}

export default AccountsPage
