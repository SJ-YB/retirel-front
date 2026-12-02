import { useEffect, useState } from 'react'
import { Modal, Space, Typography } from 'antd'

import { apiClient } from '../../api'
import { useUiStore } from '../../stores'
import type {
  OwnerDeductionsRequest,
  OwnerDeductionsResponse,
} from '../../types/bridge'
import { fmt } from '../../utils/format'
import YearAmountTable from '../../components/YearAmountTable'
import {
  hasDuplicateYear,
  sumRows,
  toRows,
} from '../../components/yearAmountRows'
import type { YearAmountRow } from '../../components/yearAmountRows'

interface PensionDeductionModalProps {
  owner: string | null // null이면 닫힘
  onClose: () => void
  onSaved: () => void
}

/**
 * 소유자 한 사람의 연도별 연금계좌 세액공제 대상금액 입력.
 *
 * 국세청 '연금보험료 등 소득·세액 공제확인서'의 연금계좌 칸 괄호 안 금액을 옮긴다.
 * 공제받은 해만 넣고, 한 번도 공제받지 않았다면 빈 채로 저장한다.
 */
function PensionDeductionModal({
  owner,
  onClose,
  onSaved,
}: PensionDeductionModalProps) {
  const { showToast } = useUiStore()
  const [rows, setRows] = useState<YearAmountRow[]>([])
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (owner == null) return
    let cancelled = false
    setRows([])
    apiClient
      .get<OwnerDeductionsResponse[]>('/v1/pension-deductions')
      .then(({ data }) => {
        if (cancelled) return
        const found = (Array.isArray(data) ? data : []).find(
          (d) => d.owner === owner,
        )
        setRows(
          toRows(
            (found?.years ?? []).map((y) => ({
              year: y.year,
              amount: y.deducted,
            })),
          ),
        )
      })
      .catch(() => {
        if (!cancelled)
          showToast({
            message: '공제 내역을 불러오지 못했습니다',
            type: 'error',
          })
      })
    return () => {
      cancelled = true
    }
  }, [owner, showToast])

  const duplicated = hasDuplicateYear(rows)

  const save = async () => {
    if (owner == null) return
    setSaving(true)
    try {
      const payload: OwnerDeductionsRequest = {
        years: rows.map((r) => ({
          year: r.year,
          deducted: String(r.amount ?? 0),
        })),
      }
      await apiClient.put(
        `/v1/pension-deductions/${encodeURIComponent(owner)}`,
        payload,
      )
      showToast({ message: '공제 내역을 저장했습니다', type: 'success' })
      onSaved()
    } catch {
      showToast({ message: '공제 내역을 저장하지 못했습니다', type: 'error' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={owner != null}
      title={`${owner ?? ''} · 연금계좌 세액공제 내역`}
      okText="저장"
      cancelText="취소"
      onOk={save}
      onCancel={onClose}
      confirmLoading={saving}
      okButtonProps={{ disabled: duplicated }}
      destroyOnHidden
    >
      <Typography.Paragraph type="secondary" style={{ fontSize: 12 }}>
        홈택스 민원증명의 &lsquo;연금보험료 등 소득·세액 공제확인서&rsquo;에서
        연금계좌 칸의 <b>괄호 안 금액(세액공제 대상금액)</b>을 연도별로
        옮겨주세요. 한 번도 공제받지 않았다면 비워 둔 채 저장합니다.
      </Typography.Paragraph>
      <Space direction="vertical" size="middle" style={{ width: '100%' }}>
        <YearAmountTable
          rows={rows}
          onChange={setRows}
          amountTitle="공제 대상금액"
          emptyText="공제받은 해가 없습니다"
        />
        <Typography.Text>
          합계 <b data-testid="deduction-total">{fmt.krw(sumRows(rows))}</b>
        </Typography.Text>
        {duplicated && (
          <Typography.Text type="danger" style={{ fontSize: 12 }}>
            같은 연도가 두 번 들어 있습니다.
          </Typography.Text>
        )}
      </Space>
    </Modal>
  )
}

export default PensionDeductionModal
