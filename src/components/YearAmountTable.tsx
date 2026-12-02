import { Button, InputNumber, Table } from 'antd'

import { newRowId } from './yearAmountRows'
import type { YearAmountRow } from './yearAmountRows'

const wonFormatter = (value: number | string | undefined) =>
  value ? Number(value).toLocaleString('en-US') : ''
const wonParser = (value: string | undefined) =>
  Number((value ?? '').replace(/[^\d]/g, ''))

export function MoneyInput({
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

interface YearAmountTableProps {
  rows: YearAmountRow[]
  onChange: (rows: YearAmountRow[]) => void
  amountTitle: string // 금액 열 제목(예: 납입액)
  emptyText: string
}

/** 연도별 금액(납입액·세액공제 대상금액 등)을 편집하는 표. */
function YearAmountTable({
  rows,
  onChange,
  amountTitle,
  emptyText,
}: YearAmountTableProps) {
  const thisYear = new Date().getFullYear()
  const update = (id: number, patch: Partial<YearAmountRow>) =>
    onChange(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)))

  const addYear = () => {
    const used = new Set(rows.map((r) => r.year))
    let year = thisYear
    while (used.has(year)) year -= 1
    onChange(
      [...rows, { id: newRowId(), year, amount: null }].sort(
        (a, b) => a.year - b.year,
      ),
    )
  }

  return (
    <>
      <Table<YearAmountRow>
        size="small"
        rowKey="id"
        dataSource={rows}
        pagination={false}
        locale={{ emptyText }}
        columns={[
          {
            title: '연도',
            key: 'year',
            render: (_, row) => (
              <InputNumber<number>
                aria-label={`연도 ${row.year}`}
                min={1990}
                max={thisYear}
                precision={0}
                value={row.year}
                onChange={(v) => v != null && update(row.id, { year: v })}
                style={{ width: 90 }}
              />
            ),
          },
          {
            title: amountTitle,
            key: 'amount',
            render: (_, row) => (
              <MoneyInput
                label={`${row.year} ${amountTitle}`}
                value={row.amount}
                onChange={(v) => update(row.id, { amount: v })}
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
                onClick={() => onChange(rows.filter((r) => r.id !== row.id))}
              >
                삭제
              </Button>
            ),
          },
        ]}
      />
      <Button onClick={addYear} style={{ alignSelf: 'flex-start' }}>
        연도 추가
      </Button>
    </>
  )
}

export default YearAmountTable
