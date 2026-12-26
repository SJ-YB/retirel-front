import { createComponentImplementation } from '@a2ui/react'
import type { ReactComponentImplementation } from '@a2ui/react'
import { Catalog } from '@a2ui/web_core'
import { CommonSchemas } from '@a2ui/web_core/v1_0'
import { z } from 'zod'

import {
  ChecklistView,
  MetricsView,
  PoliciesView,
  ShareView,
  StackView,
  TableView,
  TimelineView,
  TrendView,
} from './cards'
import type { MetricItem, PolicyItem } from './cards'
import type { CardFormat } from './format'
import type { TrendSeries } from './TrendLines'

/**
 * Ask 화면이 그릴 수 있는 카드 목록(A2UI 카탈로그). 여기 없는 컴포넌트는 그리지
 * 않는다. id와 모양은 백엔드 src/assistant/application/cards.py와 맞춘다. 저장된
 * 대화도 이 카탈로그로 그리므로, 모양을 바꿀 때는 예전 카드도 그려지게 하거나
 * id의 번호를 올려 함께 등록한다.
 */
export const CATALOG_ID = 'urn:retirel:a2ui:catalog:1'

const title = z.string()
// 데이터 모델의 한 곳을 가리키는 값({"@path": "/card1/rows"})
const data = CommonSchemas.DynamicValue
const format = z.enum(['krw', 'usd', 'percent', 'number', 'date', 'text'])

const components: ReactComponentImplementation[] = [
  createComponentImplementation(
    {
      name: 'Stack',
      schema: z.object({ asOf: z.string(), children: CommonSchemas.ChildList }),
    },
    ({ props, buildChild }) => (
      <StackView asOf={props.asOf}>
        {(props.children as unknown as (string | { id: string })[]).map((c) => {
          const id = typeof c === 'string' ? c : c.id
          return <div key={id}>{buildChild(id)}</div>
        })}
      </StackView>
    ),
  ),
  createComponentImplementation(
    { name: 'Metrics', schema: z.object({ title, items: data }) },
    ({ props }) => (
      <MetricsView title={props.title} items={props.items as MetricItem[]} />
    ),
  ),
  createComponentImplementation(
    {
      name: 'Table',
      schema: z.object({
        title,
        columns: z.array(z.object({ label: z.string(), format })),
        rows: data,
        total: z.number(),
      }),
    },
    ({ props }) => (
      <TableView
        title={props.title}
        columns={props.columns}
        rows={props.rows as unknown[][]}
        total={props.total}
      />
    ),
  ),
  createComponentImplementation(
    { name: 'Share', schema: z.object({ title, slices: data }) },
    ({ props }) => (
      <ShareView
        title={props.title}
        slices={props.slices as { label: string; value: string }[]}
      />
    ),
  ),
  createComponentImplementation(
    { name: 'Trend', schema: z.object({ title, format, series: data }) },
    ({ props }) => (
      <TrendView
        title={props.title}
        format={props.format as CardFormat}
        series={props.series as TrendSeries[]}
      />
    ),
  ),
  createComponentImplementation(
    { name: 'Timeline', schema: z.object({ title, items: data }) },
    ({ props }) => (
      <TimelineView
        title={props.title}
        items={
          props.items as {
            when: string
            title: string
            detail: string | null
          }[]
        }
      />
    ),
  ),
  createComponentImplementation(
    { name: 'Checklist', schema: z.object({ title, items: data }) },
    ({ props }) => (
      <ChecklistView
        title={props.title}
        items={props.items as { text: string; detail: string | null }[]}
      />
    ),
  ),
  createComponentImplementation(
    { name: 'Policies', schema: z.object({ title, policies: data }) },
    ({ props }) => (
      <PoliciesView
        title={props.title}
        policies={props.policies as PolicyItem[]}
      />
    ),
  ),
]

export const retirelCatalog = new Catalog(CATALOG_ID, '1.0', components, [])
