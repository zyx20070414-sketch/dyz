export interface User {
  id: number
  username: string
  email: string
  avatar: string | null
}

export interface TokenResponse {
  token: string
  user: User
}

export interface Conversation {
  id: number
  title: string
  model: string
  system_prompt: string | null
  temperature: number
  max_tokens: number
  is_pinned: boolean
  created_at: string
  updated_at: string
  last_message?: string | null
}

export interface ConversationList {
  items: Conversation[]
  total: number
  page: number
  size: number
}

export interface SearchResult {
  title: string
  url: string
  snippet: string
}

export interface Message {
  id: number
  conversation_id: number
  role: 'user' | 'assistant'
  content: string
  reasoning_content?: string | null
  prompt_tokens?: number | null
  completion_tokens?: number | null
  finished: boolean
  created_at: string
  search_results?: SearchResult[] | null
}

export interface MessageList {
  items: Message[]
  has_more: boolean
}

export interface ModelInfo {
  id: string
  name: string
  description: string
}

export type StreamState = 'idle' | 'sending' | 'streaming' | 'done' | 'stopped' | 'error'

export interface SseEvent {
  event: string
  data: Record<string, unknown>
}
