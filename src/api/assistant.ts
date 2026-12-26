import { ENV } from '../config/env.ts'
import { useAuthStore } from '../stores/authStore.ts'
import type { AssistantEvent, AssistantQuestion } from '../types/assistant.ts'

/** 도우미가 설정되지 않았다(서버에 API 키가 없음, 503). */
export class AssistantNotConfiguredError extends Error {}

/** 앞 질문에 아직 답하는 중이라 물을 수 없다(다른 구성원이 물었을 수 있음, 409). */
export class ConversationBusyError extends Error {}

/** 이어서 물으려는 대화가 지워졌다(404). */
export class ConversationMissingError extends Error {}

/** Server-Sent Events 본문을 이벤트 단위로 자른다. 남은 조각을 함께 돌려준다. */
export function splitEvents(buffer: string): {
  events: AssistantEvent[]
  rest: string
} {
  const parts = buffer.split('\n\n')
  const rest = parts.pop() ?? ''
  const events: AssistantEvent[] = []
  for (const part of parts) {
    const data = part
      .split('\n')
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trimStart())
      .join('\n')
    if (data) events.push(JSON.parse(data) as AssistantEvent)
  }
  return { events, rest }
}

/**
 * 질문을 보내고 답을 이벤트로 흘려받는다. 받기를 멈춰도 서버는 답을 끝까지 만들어
 * 기록한다. axios는 응답 본문을 흘려 읽지 못해
 * fetch를 쓴다. 인증은 apiClient와 같은 Bearer 토큰이다.
 */
export async function streamAssistantChat(
  question: AssistantQuestion,
  onEvent: (event: AssistantEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const token = useAuthStore.getState().token
  const response = await fetch(`${ENV.API_BASE_URL}/v1/assistant/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(question),
    signal,
  })

  if (response.status === 401) {
    useAuthStore.getState().clearAuth()
    window.location.href = '/auth/login'
    throw new Error('로그인이 필요합니다')
  }
  if (response.status === 503) throw new AssistantNotConfiguredError()
  if (response.status === 409) throw new ConversationBusyError()
  if (response.status === 404) throw new ConversationMissingError()
  if (!response.ok || !response.body) {
    throw new Error(`도우미 요청 실패(${response.status})`)
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const { events, rest } = splitEvents(buffer)
    buffer = rest
    events.forEach(onEvent)
  }
  buffer += decoder.decode()
  splitEvents(buffer + '\n\n').events.forEach(onEvent)
}
