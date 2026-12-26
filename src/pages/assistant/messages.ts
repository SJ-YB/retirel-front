import { fmt } from '../../utils/format'
import type {
  AnswerBlock,
  AssistantEvent,
  ConversationDetailResponse,
} from '../../types/assistant'

export interface Message {
  role: 'user' | 'assistant'
  // 질문한 사람(이메일). 답이면 null
  author: string | null
  mine: boolean
  // 글과 카드가 나온 순서대로
  blocks: AnswerBlock[]
  // 답을 만들며 조회한 데이터(화면용 이름)
  tools: string[]
  error?: string
  pending?: boolean
}

export const UNFINISHED = '답을 마치지 못했습니다. 다시 물어봐 주세요.'

export function question(text: string): Message {
  return {
    role: 'user',
    author: null,
    mine: true,
    blocks: [{ type: 'text', text }],
    tools: [],
  }
}

export function pendingAnswer(): Message {
  return {
    role: 'assistant',
    author: null,
    mine: false,
    blocks: [],
    tools: [],
    pending: true,
  }
}

/** 흘러온 이벤트 하나를 답에 더한다. */
export function applyEvent(answer: Message, event: AssistantEvent): Message {
  if (event.type === 'text' && event.text) {
    const last = answer.blocks[answer.blocks.length - 1]
    if (last?.type === 'text') {
      const joined = { ...last, text: (last.text ?? '') + event.text }
      return { ...answer, blocks: [...answer.blocks.slice(0, -1), joined] }
    }
    return {
      ...answer,
      blocks: [...answer.blocks, { type: 'text', text: event.text }],
    }
  }
  if (event.type === 'ui' && event.ui) {
    return {
      ...answer,
      blocks: [...answer.blocks, { type: 'ui', ui: event.ui }],
    }
  }
  if (event.type === 'tool') {
    const label = event.label ?? event.tool ?? '데이터'
    return answer.tools.includes(label)
      ? answer
      : { ...answer, tools: [...answer.tools, label] }
  }
  if (event.type === 'error') {
    return { ...answer, error: event.text ?? '답하지 못했습니다' }
  }
  return answer
}

/** 기록된 대화를 화면의 메시지로 바꾼다. 답이 없는 마지막 질문도 상태를 보여준다. */
export function fromDetail(detail: ConversationDetailResponse): Message[] {
  const messages = detail.messages.map(
    (m): Message => ({
      role: m.role,
      author: m.author,
      mine: m.mine,
      blocks:
        m.role === 'user' ? [{ type: 'text', text: m.content }] : m.blocks,
      tools: m.tools,
      error: m.error ?? undefined,
    }),
  )
  if (messages[messages.length - 1]?.role === 'user') {
    messages.push(
      detail.answering
        ? pendingAnswer()
        : { ...pendingAnswer(), pending: false, error: UNFINISHED },
    )
  }
  return messages
}

/** 이메일의 @ 앞부분. 화면에는 이것만 보여준다. */
export function shortName(email: string): string {
  return email.split('@')[0]
}

/** '2026-12-26T09:05:00' → '2026 12 26 09:05' (서버가 한국 시각으로 준다) */
export function formatTime(iso: string): string {
  return `${fmt.dateYmd(iso.slice(0, 10))} ${iso.slice(11, 16)}`
}
