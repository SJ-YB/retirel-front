import { useCallback, useEffect, useMemo, useState } from 'react'
import axios from 'axios'

import { apiClient } from '../api'
import { useUiStore } from '../stores'
import type {
  Account,
  AccountApiResponse,
  CreateAccountApiRequest,
  CreateAccountRequest,
  UpdateAccountApiRequest,
} from '../types/account'
import { useIsMobile } from '../hooks/useIsMobile'
import { fmt } from '../utils/format'
import { apiIdentity, fromApiAccount } from '../utils/account'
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

function AccountCard({
  account,
  onClick,
}: {
  account: Account
  onClick: () => void
}) {
  return (
    <div
      className="card"
      role="button"
      tabIndex={0}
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
      <div className="stripe" style={{ background: account.stripe }} />
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
        }}
      >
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
          style={{
            fontSize: 10,
            fontFamily: 'var(--mono)',
            letterSpacing: '0.08em',
            padding: '3px 8px',
            borderRadius: 4,
            background:
              account.currency === 'KRW'
                ? 'var(--accent-dim)'
                : 'rgba(110,231,168,0.14)',
            color:
              account.currency === 'KRW'
                ? 'var(--accent-hi)'
                : 'var(--emerald)',
          }}
        >
          {account.currency}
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
        {fmt.money(account.balance, account.currency)}
      </div>
      <div className="mono" style={{ fontSize: 11, color: 'var(--text-3)' }}>
        {account.positions != null && account.positions > 0 ? (
          <>
            {account.positions} positions ·{' '}
            <span className="pos">+{account.ytd}% YTD</span>
          </>
        ) : (
          <>현금 · 이자 {account.ytd ?? 0}%</>
        )}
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
            주식
          </div>
          <div className="mono" style={{ fontSize: 13, color: 'var(--text)' }}>
            {account.stocksPct ?? 0}%
          </div>
        </div>
        <div>
          <div className="label-caps" style={{ fontSize: 9 }}>
            현금
          </div>
          <div
            className="mono"
            style={{ fontSize: 13, color: 'var(--text-2)' }}
          >
            {account.cashPct ?? 0}%
          </div>
        </div>
        <div>
          <div className="label-caps" style={{ fontSize: 9 }}>
            거래
          </div>
          <div
            className="mono"
            style={{ fontSize: 13, color: 'var(--text-2)' }}
          >
            {account.txCount ?? 0}
          </div>
        </div>
      </div>
    </div>
  )
}

function AccountsPage() {
  const isMobile = useIsMobile()
  const [accounts, setAccounts] = useState<Account[]>([])
  const [loading, setLoading] = useState(false)
  const [modal, setModal] = useState<ModalState | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const { showToast } = useUiStore()

  const fetchAccounts = useCallback(async () => {
    setLoading(true)
    try {
      const { data } = await apiClient.get<AccountApiResponse[]>('/v1/accounts')
      setAccounts(Array.isArray(data) ? data.map(fromApiAccount) : [])
    } catch {
      showToast({ message: '계좌 목록을 불러오지 못했습니다', type: 'error' })
    } finally {
      setLoading(false)
    }
  }, [showToast])

  useEffect(() => {
    fetchAccounts()
  }, [fetchAccounts])

  const totals = useMemo(() => {
    // 고정 환율로 달러를 환산하지 않는다. 계좌 응답이 아직 잔액을 주지 않아
    // (fromApiAccount 가 모두 0원 원화로 둔다) 원화 잔액만 더한다. 달러 잔액을
    // 포함한 합계는 계좌 요약 API(#57)로 바꾼다.
    const totalKrw = accounts
      .filter((a) => a.currency === 'KRW')
      .reduce((sum, a) => sum + a.balance, 0)
    const krwCount = accounts.filter((a) => a.currency === 'KRW').length
    const usdCount = accounts.filter((a) => a.currency === 'USD').length
    const owners = new Set(accounts.map((a) => a.owner))
    return { totalKrw, krwCount, usdCount, ownerCount: owners.size }
  }, [accounts])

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
            value={fmt.krwShort(totals.totalKrw)}
            accent
          />
          <SumItem label="KRW ACCOUNTS" value={totals.krwCount} />
          <SumItem label="USD ACCOUNTS" value={totals.usdCount} />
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
