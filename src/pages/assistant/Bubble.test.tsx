import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'

import Bubble from './Bubble'

it('괄호 뒤에 조사가 붙어도 굵은 글씨로 보여준다', () => {
  render(
    <Bubble
      message={{
        role: 'assistant',
        author: null,
        mine: false,
        blocks: [
          { type: 'text', text: '**추가 투자는 없다(0원)**고 봤습니다' },
        ],
        tools: [],
      }}
    />,
  )
  expect(screen.getByText('추가 투자는 없다(0원)').tagName).toBe('STRONG')
})
