import { useEffect, useState } from 'react'
import { Button, Checkbox, Input, InputNumber, Space, Typography } from 'antd'
import dayjs from 'dayjs'

import { apiClient } from '../../api'
import { useUiStore } from '../../stores'
import type { IsaProfile } from '../../types/bridge'

interface IsaProfileSectionProps {
  bank: string
  number: string
  onSaved?: () => void
}

/**
 * ISA 과세 정보 입력 섹션.
 *
 * 납입원금은 언제든 비과세로 꺼낼 수 있고, 수익은 가입 3년이 지나야 비과세 한도
 * (일반 200만·서민형 400만 원)와 9.9% 분리과세를 받는다.
 */
function IsaProfileSection({ bank, number, onSaved }: IsaProfileSectionProps) {
  const { showToast } = useUiStore()
  const [openedOn, setOpenedOn] = useState('')
  const [lowIncome, setLowIncome] = useState(false)
  const [principal, setPrincipal] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)

  const url = `/v1/accounts/${encodeURIComponent(bank)}/${encodeURIComponent(
    number,
  )}/isa-profile`

  useEffect(() => {
    let cancelled = false
    apiClient
      .get<IsaProfile>(url)
      .then(({ data }) => {
        if (cancelled) return
        setOpenedOn(data.opened_on ?? '')
        setLowIncome(data.low_income)
        setPrincipal(Number(data.principal) || null)
      })
      .catch(() => {
        if (!cancelled)
          showToast({
            message: 'ISA 과세 정보를 불러오지 못했습니다',
            type: 'error',
          })
      })
    return () => {
      cancelled = true
    }
  }, [url, showToast])

  const save = async () => {
    setSaving(true)
    try {
      const payload: IsaProfile = {
        opened_on: openedOn || null,
        low_income: lowIncome,
        principal: String(principal ?? 0),
      }
      await apiClient.put(url, payload)
      showToast({ message: 'ISA 과세 정보를 저장했습니다', type: 'success' })
      onSaved?.()
    } catch {
      showToast({
        message: 'ISA 과세 정보를 저장하지 못했습니다',
        type: 'error',
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <Typography.Title level={5} style={{ marginTop: 0 }}>
        ISA 과세 정보
      </Typography.Title>
      <Typography.Paragraph type="secondary" style={{ fontSize: 12 }}>
        가입일로 의무가입기간(3년) 경과 여부를 판단하고, 납입원금을 넘는
        평가액을 수익으로 봅니다.
      </Typography.Paragraph>
      <Space direction="vertical" size="middle">
        <Space size="small" wrap>
          <Input
            type="date"
            aria-label="가입일"
            value={openedOn}
            max={dayjs().format('YYYY-MM-DD')}
            onChange={(e) => setOpenedOn(e.target.value)}
            style={{ width: 160 }}
          />
          <InputNumber<number>
            aria-label="납입원금"
            placeholder="납입원금(원)"
            min={0}
            precision={0}
            value={principal}
            onChange={setPrincipal}
            formatter={(value) =>
              value ? Number(value).toLocaleString('en-US') : ''
            }
            parser={(value) => Number((value ?? '').replace(/[^\d]/g, ''))}
            style={{ width: 180 }}
          />
          <Checkbox
            checked={lowIncome}
            onChange={(e) => setLowIncome(e.target.checked)}
          >
            서민형·농어민형
          </Checkbox>
        </Space>
        <Button type="primary" onClick={save} loading={saving}>
          과세 정보 저장
        </Button>
      </Space>
    </div>
  )
}

export default IsaProfileSection
