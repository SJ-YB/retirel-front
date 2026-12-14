import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import AccountFormModal from './AccountFormModal'
import { fromApiAccount } from '../../utils/account'

// 수정 모드에서만 마운트되는 섹션들은 각자의 테스트가 있으므로, 여기서는
// 어떤 섹션이 보이는지만 확인할 수 있도록 표식만 렌더링한다.
vi.mock('./AccountCredentialSection', () => ({
  default: () => <div>credential-section</div>,
}))
vi.mock('./AccountSyncSection', () => ({
  default: () => <div>sync-section</div>,
}))
vi.mock('./AccountStockEntrySection', () => ({
  default: () => <div>stock-entry-section</div>,
}))
vi.mock('./AccountDepositSection', () => ({
  default: ({ bank, number }: { bank: string; number: string }) => (
    <div>
      deposit-section:{bank}:{number}
    </div>
  ),
}))

vi.mock('./AccountBridgeSection', () => ({
  default: ({ bank, number }: { bank: string; number: string }) => (
    <div>
      bridge-section:{bank}:{number}
    </div>
  ),
}))
vi.mock('./PensionProfileSection', () => ({
  default: ({ bank, number }: { bank: string; number: string }) => (
    <div>
      pension-profile-section:{bank}:{number}
    </div>
  ),
}))
vi.mock('./IsaProfileSection', () => ({
  default: ({ bank, number }: { bank: string; number: string }) => (
    <div>
      isa-profile-section:{bank}:{number}
    </div>
  ),
}))

afterEach(() => {
  vi.clearAllMocks()
})

describe('AccountFormModal', () => {
  it('등록 시 계좌 유형은 기본으로 증권 계좌이며, 제출값에 포함된다', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn().mockResolvedValue(undefined)
    render(
      <AccountFormModal
        open
        account={null}
        onClose={() => {}}
        onSubmit={onSubmit}
        loading={false}
      />,
    )

    expect(screen.getByLabelText('계좌 유형')).toBeInTheDocument()
    expect(screen.getByText('위탁')).toBeInTheDocument()

    await user.type(screen.getByLabelText('별칭'), '메인')
    await user.type(screen.getByLabelText('계좌번호'), '123-456')
    await user.type(screen.getByLabelText('소유자'), '남편')
    await user.click(screen.getByRole('button', { name: '등록' }))

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      name: '메인',
      accountNumber: '123-456',
      ownerName: '남편',
      type: 'brokerage',
    })
  })

  it('주택청약을 고르면 제출값의 유형이 housing_subscription이다', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn().mockResolvedValue(undefined)
    render(
      <AccountFormModal
        open
        account={null}
        onClose={() => {}}
        onSubmit={onSubmit}
        loading={false}
      />,
    )

    await user.click(screen.getByLabelText('계좌 유형'))
    await user.click(await screen.findByTitle('주택청약'))

    await user.type(screen.getByLabelText('별칭'), '청약')
    await user.type(screen.getByLabelText('계좌번호'), '999-000')
    await user.type(screen.getByLabelText('소유자'), '아내')
    await user.click(screen.getByRole('button', { name: '등록' }))

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      type: 'housing_subscription',
    })
  })

  it('우리은행 주택청약 계좌를 등록할 수 있다', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn().mockResolvedValue(undefined)
    render(
      <AccountFormModal
        open
        account={null}
        onClose={() => {}}
        onSubmit={onSubmit}
        loading={false}
      />,
    )

    await user.click(screen.getByLabelText('금융사'))
    await user.click(await screen.findByTitle('우리은행'))
    await user.click(screen.getByLabelText('계좌 유형'))
    await user.click(await screen.findByTitle('주택청약'))

    await user.type(screen.getByLabelText('별칭'), '청약')
    await user.type(screen.getByLabelText('계좌번호'), '1002-123-456789')
    await user.type(screen.getByLabelText('소유자'), '아내')
    await user.click(screen.getByRole('button', { name: '등록' }))

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      bank: 'woori',
      type: 'housing_subscription',
      accountNumber: '1002-123-456789',
    })
  })

  it('수정 시 기존 유형을 보여주고 유형은 바꿀 수 있다', () => {
    const account = fromApiAccount({
      number: '123-456',
      owner: '남편',
      bank: 'woori',
      nickname: '청약',
      type: 'housing_subscription',
    })
    render(
      <AccountFormModal
        open
        account={account}
        onClose={() => {}}
        onSubmit={vi.fn()}
        loading={false}
      />,
    )

    expect(screen.getByText('주택청약')).toBeInTheDocument()
    expect(screen.getByLabelText('계좌 유형')).not.toBeDisabled()
    expect(screen.getByText('우리은행')).toBeInTheDocument()
    expect(screen.getByLabelText('금융사')).toBeDisabled()
  })

  it('수정 시 유형을 퇴직연금(IRP)으로 바꿔 제출할 수 있다', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn().mockResolvedValue(undefined)
    const account = fromApiAccount({
      number: '123-456',
      owner: '남편',
      bank: 'hantu',
      nickname: '연금',
      type: 'brokerage',
    })
    render(
      <AccountFormModal
        open
        account={account}
        onClose={() => {}}
        onSubmit={onSubmit}
        loading={false}
      />,
    )

    await user.click(screen.getByLabelText('계좌 유형'))
    await user.click(await screen.findByTitle('퇴직연금(IRP)'))
    await user.click(screen.getByRole('button', { name: '수정' }))

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ type: 'irp' })
  })

  it('한국투자증권 계좌는 연동 섹션을 보여주고 납입 섹션은 숨긴다', () => {
    const account = fromApiAccount({
      number: '123-456',
      owner: '남편',
      bank: 'hantu',
      nickname: '메인',
      type: 'brokerage',
    })
    render(
      <AccountFormModal
        open
        account={account}
        onClose={() => {}}
        onSubmit={vi.fn()}
        loading={false}
      />,
    )

    expect(screen.getByText('credential-section')).toBeInTheDocument()
    expect(screen.getByText('sync-section')).toBeInTheDocument()
    expect(screen.getByText('stock-entry-section')).toBeInTheDocument()
    expect(screen.queryByText(/deposit-section/)).not.toBeInTheDocument()
  })

  it('우리은행 계좌는 연동 섹션 대신 납입 섹션을 보여준다', () => {
    const account = fromApiAccount({
      number: '1002-123-456789',
      owner: '아내',
      bank: 'woori',
      nickname: '청약',
      type: 'housing_subscription',
    })
    render(
      <AccountFormModal
        open
        account={account}
        onClose={() => {}}
        onSubmit={vi.fn()}
        loading={false}
      />,
    )

    expect(
      screen.getByText('deposit-section:woori:1002-123-456789'),
    ).toBeInTheDocument()
    expect(screen.queryByText('credential-section')).not.toBeInTheDocument()
    expect(screen.queryByText('sync-section')).not.toBeInTheDocument()
    expect(screen.queryByText('stock-entry-section')).not.toBeInTheDocument()
  })

  it.each([
    ['pension_savings', 'pension-profile-section:hantu:111'],
    ['irp', 'pension-profile-section:hantu:111'],
    ['isa', 'isa-profile-section:hantu:111'],
  ] as const)(
    '%s 계좌는 브릿지 내역과 과세 정보 섹션을 보여준다',
    (type, expected) => {
      const account = fromApiAccount({
        number: '111',
        owner: '남편',
        bank: 'hantu',
        nickname: '세제',
        type,
      })
      render(
        <AccountFormModal
          open
          account={account}
          onClose={() => {}}
          onSubmit={vi.fn()}
          loading={false}
        />,
      )

      expect(screen.getByText(expected)).toBeInTheDocument()
      expect(screen.getByText('bridge-section:hantu:111')).toBeInTheDocument()
    },
  )

  it('증권 계좌에는 과세 정보 섹션이 없다', () => {
    const account = fromApiAccount({
      number: '111',
      owner: '남편',
      bank: 'hantu',
      nickname: '메인',
      type: 'brokerage',
    })
    render(
      <AccountFormModal
        open
        account={account}
        onClose={() => {}}
        onSubmit={vi.fn()}
        loading={false}
      />,
    )

    expect(screen.queryByText(/profile-section/)).not.toBeInTheDocument()
    expect(screen.queryByText(/bridge-section/)).not.toBeInTheDocument()
  })
})
