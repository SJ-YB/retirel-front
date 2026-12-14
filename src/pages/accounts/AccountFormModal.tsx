import { useEffect, useState } from 'react'
import { Button, Divider, Form, Input, Modal, Popconfirm, Select } from 'antd'

import type { Account, Bank, CreateAccountRequest } from '../../types/account'
import {
  ACCOUNT_TYPE_LABELS,
  BANK_LABELS,
  apiIdentity,
  isLinkedBank,
  toApiAccountType,
} from '../../utils/account'
import AccountBridgeSection from './AccountBridgeSection'
import AccountCredentialSection from './AccountCredentialSection'
import AccountDepositSection from './AccountDepositSection'
import IsaProfileSection from './IsaProfileSection'
import PensionProfileSection from './PensionProfileSection'
import AccountStockEntrySection from './AccountStockEntrySection'
import AccountSyncSection from './AccountSyncSection'

interface AccountFormModalProps {
  open: boolean
  account: Account | null
  onClose: () => void
  onSubmit: (values: CreateAccountRequest) => Promise<void>
  onDelete?: () => Promise<void>
  loading: boolean
  deleting?: boolean
}

function AccountFormModal({
  open,
  account,
  onClose,
  onSubmit,
  onDelete,
  loading,
  deleting = false,
}: AccountFormModalProps) {
  const [form] = Form.useForm<CreateAccountRequest>()
  const isEdit = !!account
  // 납입·과세 정보를 저장하면 브릿지 내역을 다시 계산해 보여준다.
  const [bridgeKey, setBridgeKey] = useState(0)
  const refreshBridge = () => setBridgeKey((k) => k + 1)

  useEffect(() => {
    if (open && account) {
      form.setFieldsValue({
        name: account.name,
        bank: apiIdentity(account).bank as Bank,
        accountNumber: account.accountNumber,
        ownerName: account.ownerName,
        type: toApiAccountType(account.type),
      })
    } else if (open) {
      form.resetFields()
    }
  }, [open, account, form])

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
      title={isEdit ? '계좌 수정' : '계좌 등록'}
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
                  title="계좌 삭제"
                  description="이 계좌를 삭제하시겠습니까?"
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
      <Form
        form={form}
        layout="vertical"
        initialValues={{ bank: 'hantu', type: 'brokerage' }}
      >
        <Form.Item
          name="name"
          label="별칭"
          rules={[{ required: true, message: '별칭을 입력해주세요' }]}
        >
          <Input placeholder="예: 주거래 계좌" />
        </Form.Item>

        <Form.Item
          name="bank"
          label="금융사"
          rules={[{ required: true, message: '금융사를 선택해주세요' }]}
        >
          <Select
            disabled={isEdit}
            options={Object.entries(BANK_LABELS).map(([value, label]) => ({
              value,
              label,
            }))}
          />
        </Form.Item>

        <Form.Item
          name="type"
          label="계좌 유형"
          rules={[{ required: true, message: '계좌 유형을 선택해주세요' }]}
        >
          {/* 앱 도입 전에 등록한 계좌를 IRP 등으로 바로잡을 수 있도록 수정 시에도
              유형은 바꿀 수 있다(IRP는 최근 3개월 체결을 연동으로 못 받는 등 규칙이 다르다). */}
          <Select
            options={Object.entries(ACCOUNT_TYPE_LABELS).map(
              ([value, label]) => ({ value, label }),
            )}
          />
        </Form.Item>

        <Form.Item
          name="accountNumber"
          label="계좌번호"
          rules={[{ required: true, message: '계좌번호를 입력해주세요' }]}
        >
          <Input placeholder="예: 123-456-789012" disabled={isEdit} />
        </Form.Item>

        <Form.Item
          name="ownerName"
          label="소유자"
          rules={[{ required: true, message: '소유자를 입력해주세요' }]}
        >
          <Input placeholder="예: 홍길동" disabled={isEdit} />
        </Form.Item>
      </Form>

      {/* 연동·납입 기록은 계좌가 이미 존재해야 하므로 수정 모드에서만 노출한다.
          증권사 연동 금융사는 자격증명·동기화를, 그 외는 납입액 수기 입력을 보여준다. */}
      {isEdit &&
        account &&
        (isLinkedBank(apiIdentity(account).bank) ? (
          <>
            <Divider />
            <AccountCredentialSection {...apiIdentity(account)} />
            <Divider />
            <AccountSyncSection {...apiIdentity(account)} />
            <Divider />
            <AccountStockEntrySection {...apiIdentity(account)} />
          </>
        ) : (
          <>
            <Divider />
            <AccountDepositSection {...apiIdentity(account)} />
          </>
        ))}
      {/* 세제 혜택 계좌는 55세 전에 지금 꺼낼 때의 세후 내역(브릿지)을 보여주고,
          그 계산에 쓸 과세 정보를 받는다.
          저장된 유형 기준이라, 유형을 바꿨다면 저장 후 다시 열어야 보인다. */}
      {isEdit &&
        account &&
        (account.type === '연금저축' || account.type === '퇴직연금(IRP)') && (
          <>
            <Divider />
            <AccountBridgeSection
              {...apiIdentity(account)}
              refreshKey={bridgeKey}
            />
            <Divider />
            <PensionProfileSection
              {...apiIdentity(account)}
              onSaved={refreshBridge}
            />
          </>
        )}
      {isEdit && account && account.type === 'ISA' && (
        <>
          <Divider />
          <AccountBridgeSection
            {...apiIdentity(account)}
            refreshKey={bridgeKey}
          />
          <Divider />
          <IsaProfileSection
            {...apiIdentity(account)}
            onSaved={refreshBridge}
          />
        </>
      )}
    </Modal>
  )
}

export default AccountFormModal
