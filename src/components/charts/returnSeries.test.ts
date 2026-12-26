import { describe, expect, it } from 'vitest'

import { mergeSeries } from './returnSeries'

describe('mergeSeries', () => {
  it('날짜별로 합치고 없는 값은 비운다', () => {
    expect(
      mergeSeries([
        {
          key: 'a',
          name: 'A',
          color: '#000',
          points: [{ date: '2025-01-02', pct: 1 }],
        },
        {
          key: 'b',
          name: 'B',
          color: '#111',
          points: [
            { date: '2025-01-01', pct: 0 },
            { date: '2025-01-02', pct: 2 },
          ],
        },
      ]),
    ).toEqual([
      { date: '2025-01-01', b: 0 },
      { date: '2025-01-02', a: 1, b: 2 },
    ])
  })
})
