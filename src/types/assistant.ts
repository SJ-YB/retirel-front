import type { AgentToRendererMessage } from '@a2ui/web_core/v1_0'

// GET /api/v1/assistant/status
export interface AssistantStatusResponse {
  configured: boolean
  model: string
}

// 답에 붙는 카드. 백엔드가 만든 A2UI 메시지다.
export type A2uiMessage = AgentToRendererMessage

// POST /api/v1/assistant/chat 의 Body. conversation_id가 없으면 새 대화다.
export interface AssistantQuestion {
  question: string
  conversation_id?: string
}

// POST /api/v1/assistant/chat 의 Server-Sent Events 한 건(data의 JSON).
export interface AssistantEvent {
  type: 'conversation' | 'text' | 'tool' | 'ui' | 'done' | 'error'
  text?: string | null
  tool?: string | null
  label?: string | null
  ui?: A2uiMessage | null
  stop_reason?: string | null
  usage?: Record<string, number> | null
  conversation_id?: string | null
  title?: string | null
}

// GET /api/v1/assistant/conversations 의 한 건
export interface ConversationResponse {
  id: string
  title: string
  author: string
  mine: boolean
  created_at: string
  updated_at: string
  messages: number
}

export interface AnswerBlock {
  type: 'text' | 'ui'
  text?: string | null
  ui?: A2uiMessage | null
}

export interface ConversationMessageResponse {
  role: 'user' | 'assistant'
  author: string | null
  mine: boolean
  content: string
  blocks: AnswerBlock[]
  tools: string[]
  error: string | null
  created_at: string
}

// GET /api/v1/assistant/conversations/{id}
export interface ConversationDetailResponse {
  conversation: ConversationResponse
  messages: ConversationMessageResponse[]
  answering: boolean
}
