import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { A2uiMessage } from '../../types/assistant'
import CardSurface from './CardSurface'
import { CATALOG_ID } from './catalog'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

// 백엔드 CardBuilder가 만드는 모양 그대로다.
function surface(
  components: Record<string, unknown>[],
  dataModel: Record<string, unknown>,
  catalogId = CATALOG_ID,
): A2uiMessage {
  return {
    version: '1.0',
    createSurface: {
      surfaceId: 'cards-1',
      catalogId,
      components: [
        {
          id: 'root',
          component: 'Stack',
          asOf: '2026-12-26',
          children: components.map((c) => c.id),
        },
        ...components,
      ],
      dataModel,
    },
  } as unknown as A2uiMessage
}

describe('CardSurface', () => {
  it('지표와 표를 데이터 모델의 값으로 그린다', () => {
    render(
      <CardSurface
        message={surface(
          [
            {
              id: 'card1',
              component: 'Metrics',
              title: '요약',
              items: { '@path': '/card1/items' },
            },
            {
              id: 'card2',
              component: 'Table',
              title: '계좌',
              columns: [
                { label: '이름', format: 'text' },
                { label: '평가액', format: 'krw' },
              ],
              rows: { '@path': '/card2/rows' },
              total: 5,
            },
          ],
          {
            card1: {
              items: [
                {
                  label: '주식',
                  value: '120000000',
                  format: 'krw',
                  computed: false,
                  note: null,
                },
                {
                  label: '비율',
                  value: '약 3배',
                  format: 'text',
                  computed: true,
                  note: null,
                },
              ],
            },
            card2: { rows: [['연금', '30000000']] },
          },
        )}
      />,
    )
    expect(screen.getByText('1억 2,000만 원')).toBeInTheDocument()
    expect(screen.getByText('도우미 계산')).toBeInTheDocument()
    expect(screen.getByText('3,000만 원')).toBeInTheDocument()
    expect(screen.getByText('전체 5개 중 1개')).toBeInTheDocument()
    expect(screen.getByText('2026 12 26 조회 기준')).toBeInTheDocument()
  })

  it('제도 카드에 재확인 필요와 원문 링크를 보여준다', () => {
    render(
      <CardSurface
        message={surface(
          [
            {
              id: 'card1',
              component: 'Policies',
              title: '제도',
              policies: { '@path': '/card1/policies' },
            },
          ],
          {
            card1: {
              policies: [
                {
                  id: 'p',
                  title: 'ISA',
                  summary: '요약',
                  details: ['자세한 내용'],
                  conditions: ['조건'],
                  source_name: '법령',
                  source_url: 'https://www.law.go.kr/x',
                  checked_on: '2026-12-26',
                  needs_recheck: true,
                  recheck_note: '법이 바뀝니다',
                },
              ],
            },
          },
        )}
      />,
    )
    expect(screen.getByText('재확인 필요')).toBeInTheDocument()
    expect(screen.getByText('법이 바뀝니다')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '법령' })).toHaveAttribute(
      'href',
      'https://www.law.go.kr/x',
    )
  })

  it.each([
    ['모르는 카탈로그', surface([], {}, 'urn:other')],
    ['모양이 다른 메시지', { version: '1.0' } as unknown as A2uiMessage],
  ])('%s는 안내로 바꾼다', (_name, message) => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(<CardSurface message={message} />)
    expect(screen.getByRole('note')).toHaveTextContent('표시할 수 없습니다')
  })
})
