import { useCallback, useEffect, useState } from 'react'
import { Button, InputNumber, Space, Table, Typography } from 'antd'

import { apiClient } from '../../api'
import { useUiStore } from '../../stores'
import type {
  PensionProfileRequest,
  PensionProfileResponse,
} from '../../types/bridge'
import { fmt } from '../../utils/format'

interface PensionProfileSectionProps {
  bank: string
  number: string
}

interface Row {
  id: number // 화면에서만 쓰는 행 식별자(연도를 바꿔도 유지된다)
  year: number
  contributed: number | null
  deducted: number | null
}

let nextRowId = 1
const newRowId = () => nextRowId++

const wonFormatter = (value: number | string | undefined) =>
  value ? Number(value).toLocaleString('en-US') : ''
const wonParser = (value: string | undefined) =>
  Number((value ?? '').replace(/[^\d]/g, ''))

function MoneyInput({
  label,
  value,
  onChange,
}: {
  label: string
  value: number | null
  onChange: (v: number | null) => void
}) {
  return (
    <InputNumber<number>
      aria-label={label}
      placeholder="0"
      min={0}
      precision={0}
      value={value}
      onChange={onChange}
      formatter={wonFormatter}
      parser={wonParser}
      style={{ width: 150 }}
    />
  )
}

/**
 * 연금계좌(연금저축·IRP)의 과세 정보 입력 섹션.
 *
 * 55세 전에 꺼낼 때 세액공제 받지 않은 납입금은 비과세, 나머지는 16.5%가
 * 붙는다. 세액공제 여부는 연말정산 결과라 연동으로 알 수 없어 연도별로 적는다.
 */
function PensionProfileSection({ bank, number }: PensionProfileSectionProps) {
  const { showToast } = useUiStore()
  const [rows, setRows] = useState<Row[]>([])
  const [priorWithdrawals, setPriorWithdrawals] = useState<number | null>(null)
  const [deferredIncome, setDeferredIncome] = useState<number | null>(null)
  const [deferredTax, setDeferredTax] = useState<number | null>(null)
  const [nonDeducted, setNonDeducted] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)

  const url = `/v1/accounts/${encodeURIComponent(bank)}/${encodeURIComponent(
    number,
  )}/pension-profile`

  const apply = useCallback((data: PensionProfileResponse) => {
    setRows(
      data.contributions.map((c) => ({
        id: newRowId(),
        year: c.year,
        contributed: Number(c.contributed),
        deducted: Number(c.deducted),
      })),
    )
    setPriorWithdrawals(Number(data.prior_withdrawals) || null)
    setDeferredIncome(Number(data.deferred_retirement_income) || null)
    setDeferredTax(Number(data.deferred_retirement_tax) || null)
    setNonDeducted(Number(data.non_deducted_principal))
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
            message: '연금 과세 정보를 불러오지 못했습니다',
            type: 'error',
          })
      })
    return () => {
      cancelled = true
    }
  }, [url, apply, showToast])

  const addYear = () => {
    const thisYear = new Date().getFullYear()
    const used = new Set(rows.map((r) => r.year))
    let year = thisYear
    while (used.has(year)) year -= 1
    setRows(
      [
        ...rows,
        { id: newRowId(), year, contributed: null, deducted: null },
      ].sort((a, b) => a.year - b.year),
    )
  }

  const update = (id: number, patch: Partial<Row>) =>
    setRows(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)))

  const invalidRow = rows.find((r) => (r.deducted ?? 0) > (r.contributed ?? 0))
  const duplicated = new Set(rows.map((r) => r.year)).size !== rows.length

  const save = async () => {
    setSaving(true)
    try {
      const payload: PensionProfileRequest = {
        contributions: rows.map((r) => ({
          year: r.year,
          contributed: String(r.contributed ?? 0),
          deducted: String(r.deducted ?? 0),
        })),
        prior_withdrawals: String(priorWithdrawals ?? 0),
        deferred_retirement_income: String(deferredIncome ?? 0),
        deferred_retirement_tax: String(deferredTax ?? 0),
      }
      const { data } = await apiClient.put<PensionProfileResponse>(url, payload)
      apply(data)
      showToast({ message: '연금 과세 정보를 저장했습니다', type: 'success' })
    } catch {
      showToast({
        message: '연금 과세 정보를 저장하지 못했습니다',
        type: 'error',
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <Typography.Title level={5} style={{ marginTop: 0 }}>
        연금 과세 정보
      </Typography.Title>
      <Typography.Paragraph type="secondary" style={{ fontSize: 12 }}>
        연도별 납입액과 그중 연말정산에서 세액공제 받은 금액을 적어주세요. 55세
        전에 꺼낼 때 세액공제 받지 않은 납입금은 비과세, 나머지는 16.5%로
        계산합니다.
      </Typography.Paragraph>

      <Space direction="vertical" size="middle" style={{ width: '100%' }}>
        {nonDeducted != null && (
          <Space size="small">
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              비과세로 꺼낼 수 있는 원금
            </Typography.Text>
            <Typography.Text strong data-testid="pension-non-deducted">
              {fmt.krw(nonDeducted)}
            </Typography.Text>
          </Space>
        )}

        <Table<Row>
          size="small"
          rowKey="id"
          dataSource={rows}
          pagination={false}
          locale={{ emptyText: '입력한 납입 내역이 없습니다' }}
          columns={[
            {
              title: '연도',
              dataIndex: 'year',
              key: 'year',
              render: (_, row) => (
                <InputNumber<number>
                  aria-label={`연도 ${row.year}`}
                  min={1990}
                  max={new Date().getFullYear()}
                  precision={0}
                  value={row.year}
                  onChange={(v) => v != null && update(row.id, { year: v })}
                  style={{ width: 90 }}
                />
              ),
            },
            {
              title: '납입액',
              key: 'contributed',
              render: (_, row) => (
                <MoneyInput
                  label={`${row.year} 납입액`}
                  value={row.contributed}
                  onChange={(v) => update(row.id, { contributed: v })}
                />
              ),
            },
            {
              title: '세액공제 받은 금액',
              key: 'deducted',
              render: (_, row) => (
                <MoneyInput
                  label={`${row.year} 세액공제`}
                  value={row.deducted}
                  onChange={(v) => update(row.id, { deducted: v })}
                />
              ),
            },
            {
              title: '',
              key: 'actions',
              width: 64,
              render: (_, row) => (
                <Button
                  danger
                  type="link"
                  size="small"
                  onClick={() => setRows(rows.filter((r) => r.id !== row.id))}
                >
                  삭제
                </Button>
              ),
            },
          ]}
        />
        <Button onClick={addYear}>연도 추가</Button>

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

        {(invalidRow || duplicated) && (
          <Typography.Text type="danger" style={{ fontSize: 12 }}>
            {duplicated
              ? '같은 연도가 두 번 들어 있습니다.'
              : `${invalidRow?.year}년 세액공제 금액이 납입액보다 큽니다.`}
          </Typography.Text>
        )}
        <Button
          type="primary"
          onClick={save}
          loading={saving}
          disabled={!!invalidRow || duplicated}
        >
          과세 정보 저장
        </Button>
      </Space>
    </div>
  )
}

export default PensionProfileSection
