import { http } from './http'
import type {
  Conversation,
  ConversationList,
  MessageList,
  ModelInfo,
} from '../types'

export function listConversations(params?: {
  page?: number
  size?: number
  keyword?: string
}) {
  const q = new URLSearchParams()
  if (params?.page) q.set('page', String(params.page))
  if (params?.size) q.set('size', String(params.size))
  if (params?.keyword) q.set('keyword', params.keyword)
  const qs = q.toString()
  return http<ConversationList>(`/conversations${qs ? `?${qs}` : ''}`)
}

export function createConversation(data?: { title?: string; model?: string }) {
  return http<Conversation>('/conversations', {
    method: 'POST',
    body: JSON.stringify(data || {}),
  })
}

export function getConversation(id: number) {
  return http<Conversation>(`/conversations/${id}`)
}

export function updateConversation(
  id: number,
  data: Partial<{
    title: string
    is_pinned: boolean
    model: string
    temperature: number
    max_tokens: number
    system_prompt: string | null
  }>,
) {
  return http<Conversation>(`/conversations/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  })
}

export function deleteConversation(id: number) {
  return http<void>(`/conversations/${id}`, { method: 'DELETE' })
}

export function listMessages(
  id: number,
  params?: { before_id?: number; size?: number },
) {
  const q = new URLSearchParams()
  if (params?.before_id) q.set('before_id', String(params.before_id))
  if (params?.size) q.set('size', String(params.size))
  const qs = q.toString()
  return http<MessageList>(
    `/conversations/${id}/messages${qs ? `?${qs}` : ''}`,
  )
}

export function deleteMessage(id: number) {
  return http<void>(`/messages/${id}`, { method: 'DELETE' })
}

export function listModels() {
  return http<ModelInfo[]>('/models')
}
