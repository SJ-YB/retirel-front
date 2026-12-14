import { useCallback, useEffect, useState } from 'react'
import { Button, Space, Typography } from 'antd'

import { apiClient } from '../../api'
import { useUiStore } from '../../stores'
import type {
  PensionProfileRequest,
  PensionProfileResponse,
} from '../../types/bridge'
import { fmt } from '../../utils/format'
import YearAmountTable, { MoneyInput } from '../../components/YearAmountTable'
import {
  hasDuplicateYear,
  sumRows,
  toRows,
} from '../../components/yearAmountRows'
import type { YearAmountRow } from '../../components/yearAmountRows'

interface PensionProfileSectionProps {
  bank: string
  number: string
  onSaved?: () => void
}

/**
 * 연금계좌(연금저축·IRP)의 납입 내역 입력 섹션.
 *
 * 세액공제는 사람 단위라(어느 계좌의 돈이 공제받았는지 정해지지 않는다) 계좌에는
 * 연도별 납입액만 적는다. 공제 내역은 같은 모달의 브릿지 내역에서 소유자별로 넣는다.
 */
function PensionProfileSection({
  bank,
  number,
  onSaved,
}: PensionProfileSectionProps) {
  const { showToast } = useUiStore()
  const [rows, setRows] = useState<YearAmountRow[]>([])
  const [priorWithdrawals, setPriorWithdrawals] = useState<number | null>(null)
  const [deferredIncome, setDeferredIncome] = useState<number | null>(null)
  const [deferredTax, setDeferredTax] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)

  const url = `/v1/accounts/${encodeURIComponent(bank)}/${encodeURIComponent(
    number,
  )}/pension-profile`

  const apply = useCallback((data: PensionProfileResponse) => {
    setRows(
      toRows(
        data.contributions.map((c) => ({
          year: c.year,
          amount: c.contributed,
        })),
      ),
    )
    setPriorWithdrawals(Number(data.prior_withdrawals) || null)
    setDeferredIncome(Number(data.deferred_retirement_income) || null)
    setDeferredTax(Number(data.deferred_retirement_tax) || null)
  }, [])

  useEffect(() => {
    let cancelled = false
    apiClient
      .get<PensionProfileResponse>(url)
      .then(({ data }) => {
        if (!cancelled) apply(data)
      })
      .catch(() => {
        if (!cancelled)
          showToast({
            message: '연금 납입 내역을 불러오지 못했습니다',
            type: 'error',
          })
      })
    return () => {
      cancelled = true
    }
  }, [url, apply, showToast])

  const duplicated = hasDuplicateYear(rows)

  const save = async () => {
    setSaving(true)
    try {
      const payload: PensionProfileRequest = {
        contributions: rows.map((r) => ({
          year: r.year,
          contributed: String(r.amount ?? 0),
        })),
        prior_withdrawals: String(priorWithdrawals ?? 0),
        deferred_retirement_income: String(deferredIncome ?? 0),
        deferred_retirement_tax: String(deferredTax ?? 0),
      }
      const { data } = await apiClient.put<PensionProfileResponse>(url, payload)
      apply(data)
      showToast({ message: '연금 납입 내역을 저장했습니다', type: 'success' })
      onSaved?.()
    } catch {
      showToast({
        message: '연금 납입 내역을 저장하지 못했습니다',
        type: 'error',
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <Typography.Title level={5} style={{ marginTop: 0 }}>
        연금 납입 내역
      </Typography.Title>
      <Typography.Paragraph type="secondary" style={{ fontSize: 12 }}>
        이 계좌에 연도별로 납입한 금액을 적어주세요(ISA 만기 이전금 포함).
        연말정산 간소화 자료나 증권사 납입증명서에서 확인할 수 있습니다.
        세액공제 내역은 사람 단위라 위 브릿지 내역에서 소유자별로 입력합니다.
      </Typography.Paragraph>

      <Space direction="vertical" size="middle" style={{ width: '100%' }}>
        <Space size="small">
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            납입액 합계
          </Typography.Text>
          <Typography.Text strong data-testid="pension-total-contributed">
            {fmt.krw(sumRows(rows))}
          </Typography.Text>
        </Space>

        <YearAmountTable
          rows={rows}
          onChange={setRows}
          amountTitle="납입액"
          emptyText="입력한 납입 내역이 없습니다"
        />

        <Space size="small" wrap align="center">
          <Typography.Text style={{ fontSize: 12, width: 140 }}>
            지금까지 중도인출한 금액
          </Typography.Text>
          <MoneyInput
            label="과거 인출액"
            value={priorWithdrawals}
            onChange={setPriorWithdrawals}
          />
        </Space>
        <Space size="small" wrap align="center">
          <Typography.Text style={{ fontSize: 12, width: 140 }}>
            퇴직금 이전분(이연퇴직소득)
          </Typography.Text>
          <MoneyInput
            label="이연퇴직소득"
            value={deferredIncome}
            onChange={setDeferredIncome}
          />
          <Typography.Text style={{ fontSize: 12 }}>
            이연퇴직소득세
          </Typography.Text>
          <MoneyInput
            label="이연퇴직소득세"
            value={deferredTax}
            onChange={setDeferredTax}
          />
        </Space>

        {duplicated && (
          <Typography.Text type="danger" style={{ fontSize: 12 }}>
            같은 연도가 두 번 들어 있습니다.
          </Typography.Text>
        )}
        <Button
          type="primary"
          onClick={save}
          loading={saving}
          disabled={duplicated}
        >
          납입 내역 저장
        </Button>
      </Space>
    </div>
  )
}

export default PensionProfileSection
