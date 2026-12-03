import { useEffect } from 'react'
import { Button, Form, Input, InputNumber, Modal, Popconfirm } from 'antd'

import type { LoanFormValues, LoanResponse } from '../../types/loan'

interface LoanFormModalProps {
  open: boolean
  loan: LoanResponse | null
  onClose: () => void
  onSubmit: (values: LoanFormValues) => Promise<void>
  onDelete?: () => Promise<void>
  loading: boolean
  deleting?: boolean
}

/**
 * 대출 등록·수정 모달. 자산 화면 부채 탭에서 연다.
 *
 * 별칭·대출금액·현재 잔액·금리·시작일·만기일만 받는다. 계좌 정보는 받지 않는다.
 * 순자산에서는 대출금액이 아니라 현재 잔액을 뺀다. 잔액을 비워 두면 백엔드가
 * 대출금액으로 채운다.
 * 값 검증(대출금액 양수, 잔액·금리 0 이상)은 백엔드가 최종 판단하지만, 같은 규칙을
 * 폼에도 걸어 명백한 오입력은 요청 전에 막는다.
 */
function LoanFormModal({
  open,
  loan,
  onClose,
  onSubmit,
  onDelete,
  loading,
  deleting = false,
}: LoanFormModalProps) {
  const [form] = Form.useForm<LoanFormValues>()
  const isEdit = !!loan

  useEffect(() => {
    if (open && loan) {
      form.setFieldsValue({
        alias: loan.alias,
        principal: Number(loan.principal),
        balance: Number(loan.balance),
        interest_rate: Number(loan.interest_rate),
        started_on: loan.started_on ?? '',
        maturity_date: loan.maturity_date,
      })
    } else if (open) {
      form.resetFields()
    }
  }, [open, loan, form])

  const handleOk = async () => {
    try {
      const values = await form.validateFields()
      await onSubmit(values)
    } catch {
      // Ant Design Form이 인라인 에러를 표시하므로 별도 처리 불필요
    }
  }

  return (
    <Modal
      title={isEdit ? '대출 수정' : '대출 등록'}
      open={open}
      onOk={handleOk}
      onCancel={onClose}
      okText={isEdit ? '수정' : '등록'}
      cancelText="취소"
      confirmLoading={loading}
      destroyOnClose
      footer={
        isEdit
          ? [
              onDelete ? (
                <Popconfirm
                  key="delete"
                  title="대출 삭제"
                  description="이 대출을 삭제하시겠습니까?"
                  okText="삭제"
                  cancelText="취소"
                  okButtonProps={{ danger: true }}
                  onConfirm={onDelete}
                >
                  <Button danger loading={deleting} style={{ float: 'left' }}>
                    삭제
                  </Button>
                </Popconfirm>
              ) : null,
              <Button key="cancel" onClick={onClose}>
                취소
              </Button>,
              <Button
                key="ok"
                type="primary"
                loading={loading}
                onClick={handleOk}
              >
                수정
              </Button>,
            ]
          : undefined
      }
    >
      <Form form={form} layout="vertical">
        <Form.Item
          name="alias"
          label="별칭"
          rules={[
            {
              required: true,
              whitespace: true,
              message: '별칭을 입력해주세요',
            },
          ]}
        >
          <Input placeholder="예: 주택담보대출" />
        </Form.Item>

        <Form.Item
          name="principal"
          label="대출금액"
          rules={[
            { required: true, message: '대출금액을 입력해주세요' },
            {
              type: 'number',
              min: 1,
              message: '대출금액은 0보다 커야 합니다',
            },
          ]}
        >
          <InputNumber<number>
            style={{ width: '100%' }}
            min={0}
            step={1000000}
            formatter={(value) =>
              `${value ?? ''}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
            }
            parser={(value) => Number((value ?? '').replace(/,/g, ''))}
            addonAfter="원"
          />
        </Form.Item>

        <Form.Item
          name="balance"
          label="현재 잔액"
          extra="비워 두면 대출금액으로 저장합니다"
          rules={[
            {
              type: 'number',
              min: 0,
              message: '현재 잔액은 0 이상이어야 합니다',
            },
          ]}
        >
          <InputNumber<number>
            style={{ width: '100%' }}
            min={0}
            step={1000000}
            formatter={(value) =>
              `${value ?? ''}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
            }
            parser={(value) => Number((value ?? '').replace(/,/g, ''))}
            addonAfter="원"
          />
        </Form.Item>

        <Form.Item
          name="interest_rate"
          label="금리 (연, %)"
          rules={[
            { required: true, message: '금리를 입력해주세요' },
            { type: 'number', min: 0, message: '금리는 0 이상이어야 합니다' },
          ]}
        >
          <InputNumber<number>
            style={{ width: '100%' }}
            min={0}
            step={0.1}
            precision={3}
            addonAfter="%"
          />
        </Form.Item>

        <Form.Item name="started_on" label="시작일">
          {/* 비워 두면 등록한 날부터 순자산 추이에 반영된다. */}
          <Input type="date" />
        </Form.Item>

        <Form.Item
          name="maturity_date"
          label="만기일"
          rules={[{ required: true, message: '만기일을 입력해주세요' }]}
        >
          {/* 네이티브 date 입력. 모바일 키패드·달력을 그대로 쓰고 값은 YYYY-MM-DD다. */}
          <Input type="date" />
        </Form.Item>
      </Form>
    </Modal>
  )
}

export default LoanFormModal
