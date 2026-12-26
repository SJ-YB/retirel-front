import { Component, useMemo } from 'react'
import type { ReactNode } from 'react'
import { A2uiSurface } from '@a2ui/react'
import { MessageProcessor } from '@a2ui/web_core'

import type { A2uiMessage } from '../../types/assistant'
import { retirelCatalog } from './catalog'

function Unsupported() {
  return (
    <div className="muted" role="note" style={{ fontSize: 12 }}>
      이 카드는 표시할 수 없습니다.
    </div>
  )
}

/** 카드 하나가 잘못돼도 대화 전체가 사라지지 않게 막는다. */
class CardBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? <Unsupported /> : this.props.children
  }
}

function open(message: A2uiMessage) {
  try {
    const processor = new MessageProcessor([retirelCatalog])
    processor.processMessages([message])
    return [...processor.model.surfacesMap.values()][0] ?? null
  } catch {
    return null
  }
}

/** 답에 붙은 카드 묶음. 서버가 보낸 A2UI 메시지 하나를 그린다. */
function CardSurface({ message }: { message: A2uiMessage }) {
  const surface = useMemo(() => open(message), [message])
  if (!surface) return <Unsupported />
  return (
    <CardBoundary>
      <A2uiSurface surface={surface} />
    </CardBoundary>
  )
}

export default CardSurface
