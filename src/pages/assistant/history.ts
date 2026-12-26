import type { AssistantTurn } from '../../types/assistant'

export interface Message {
  role: 'user' | 'assistant'
  content: string
  // 답을 만들며 조회한 데이터(화면용 이름)
  tools: string[]
  error?: string
  pending?: boolean
}

// 서버가 받는 최대 메시지 수. 넘으면 오래된 것부터 뺀다.
export const MAX_HISTORY = 40

/** 서버에 보낼 대화 기록: 끝난 질문과 답의 글자만, 실패한 답은 뺀다. */
export function toHistory(messages: Message[]): AssistantTurn[] {
  const turns = messages
    .filter((m) => !m.pending && !m.error && m.content.trim() !== '')
    .map((m) => ({ role: m.role, content: m.content }))
    .slice(-MAX_HISTORY)
  // 잘라낸 결과가 답으로 시작하면 그 답도 뺀다(질문으로 시작하게).
  while (turns.length > 0 && turns[0].role === 'assistant') turns.shift()
  return turns
}
