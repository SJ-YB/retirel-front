// GET /api/v1/assistant/status
export interface AssistantStatusResponse {
  configured: boolean
  model: string
}

export interface AssistantTurn {
  role: 'user' | 'assistant'
  content: string
}

// POST /api/v1/assistant/chat 의 Server-Sent Events 한 건(data의 JSON).
export interface AssistantEvent {
  type: 'text' | 'tool' | 'done' | 'error'
  text?: string | null
  tool?: string | null
  label?: string | null
  stop_reason?: string | null
  usage?: Record<string, number> | null
}
