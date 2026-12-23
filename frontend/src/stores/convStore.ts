import { create } from 'zustand'
import type {
  Conversation,
  Message,
  SearchResult,
  StreamState,
} from '../types'
import * as convApi from '../api/convs'
import { streamSSE } from '../api/sse'

interface ConvState {
  conversations: Conversation[]
  currentId: number | null
  messages: Message[]
  streamState: StreamState
  pendingContent: string
  pendingReasoning: string
  pendingSearch: SearchResult[]
  errorMessage: string | null
  abortController: AbortController | null
  loadingList: boolean
  loadingMessages: boolean

  loadConversations: (keyword?: string) => Promise<void>
  createConversation: (model?: string) => Promise<Conversation>
  selectConversation: (id: number | null) => Promise<void>
  renameConversation: (id: number, title: string) => Promise<void>
  pinConversation: (id: number, pinned: boolean) => Promise<void>
  removeConversation: (id: number) => Promise<void>
  updateModel: (id: number, model: string) => Promise<void>
  sendMessage: (content: string, opts?: {
    model?: string
    webSearch?: boolean
  }) => Promise<void>
  stopStreaming: () => void
  regenerate: (opts?: { model?: string; webSearch?: boolean }) => Promise<void>
  resetStream: () => void
}

export const useConvStore = create<ConvState>((set, get) => ({
  conversations: [],
  currentId: null,
  messages: [],
  streamState: 'idle',
  pendingContent: '',
  pendingReasoning: '',
  pendingSearch: [],
  errorMessage: null,
  abortController: null,
  loadingList: false,
  loadingMessages: false,

  loadConversations: async (keyword) => {
    set({ loadingList: true })
    try {
      const res = await convApi.listConversations({ size: 100, keyword })
      set({ conversations: res.items })
    } finally {
      set({ loadingList: false })
    }
  },

  createConversation: async (model) => {
    const conv = await convApi.createConversation({ model })
    set((s) => ({
      conversations: [conv, ...s.conversations],
      currentId: conv.id,
      messages: [],
    }))
    return conv
  },

  selectConversation: async (id) => {
    const { abortController, streamState } = get()
    if (streamState === 'streaming' || streamState === 'sending') {
      abortController?.abort()
    }
    set({
      currentId: id,
      messages: [],
      pendingContent: '',
      pendingReasoning: '',
      pendingSearch: [],
      streamState: 'idle',
      errorMessage: null,
      abortController: null,
    })
    if (id == null) return
    set({ loadingMessages: true })
    try {
      const [msgs, conv] = await Promise.all([
        convApi.listMessages(id),
        convApi.getConversation(id),
      ])
      set((s) => ({
        messages: msgs.items,
        conversations: s.conversations.map((c) =>
          c.id === conv.id ? { ...c, ...conv } : c,
        ),
      }))
    } finally {
      set({ loadingMessages: false })
    }
  },

  renameConversation: async (id, title) => {
    const conv = await convApi.updateConversation(id, { title })
    set((s) => ({
      conversations: s.conversations.map((c) =>
        c.id === id ? { ...c, ...conv } : c,
      ),
    }))
  },

  pinConversation: async (id, pinned) => {
    const conv = await convApi.updateConversation(id, { is_pinned: pinned })
    set((s) => ({
      conversations: s.conversations
        .map((c) => (c.id === id ? { ...c, ...conv } : c))
        .sort((a, b) => Number(b.is_pinned) - Number(a.is_pinned)),
    }))
  },

  removeConversation: async (id) => {
    await convApi.deleteConversation(id)
    const { currentId } = get()
    set((s) => ({
      conversations: s.conversations.filter((c) => c.id !== id),
      currentId: currentId === id ? null : currentId,
      messages: currentId === id ? [] : s.messages,
    }))
  },

  updateModel: async (id, model) => {
    const conv = await convApi.updateConversation(id, { model })
    set((s) => ({
      conversations: s.conversations.map((c) =>
        c.id === id ? { ...c, ...conv } : c,
      ),
    }))
  },

  resetStream: () =>
    set({
      streamState: 'idle',
      pendingContent: '',
      pendingReasoning: '',
      pendingSearch: [],
      errorMessage: null,
      abortController: null,
    }),

  stopStreaming: () => {
    get().abortController?.abort()
    set({ streamState: 'stopped' })
  },

  sendMessage: async (content, opts) => {
    const state = get()
    if (state.streamState === 'streaming' || state.streamState === 'sending') {
      return
    }

    let convId = state.currentId
    if (convId == null) {
      const conv = await get().createConversation(opts?.model)
      convId = conv.id
    }

    const tempUser: Message = {
      id: -Date.now(),
      conversation_id: convId,
      role: 'user',
      content,
      finished: true,
      created_at: new Date().toISOString(),
    }

    set({
      messages: [...get().messages, tempUser],
      streamState: 'sending',
      pendingContent: '',
      pendingReasoning: '',
      pendingSearch: [],
      errorMessage: null,
    })

    const controller = streamSSE(
      '/chat/stream',
      {
        conversation_id: convId,
        content,
        model: opts?.model,
        web_search: opts?.webSearch ?? false,
      },
      {
        onEvent: (evt) => {
          if (evt.event === 'search') {
            const results = (evt.data.results as SearchResult[]) || []
            set({ pendingSearch: results, streamState: 'streaming' })
          } else if (evt.event === 'delta') {
            set((s) => ({
              streamState: 'streaming',
              pendingContent:
                s.pendingContent + String(evt.data.content || ''),
            }))
          } else if (evt.event === 'reasoning') {
            set((s) => ({
              streamState: 'streaming',
              pendingReasoning:
                s.pendingReasoning + String(evt.data.content || ''),
            }))
          } else if (evt.event === 'done') {
            const messageId = Number(evt.data.message_id)
            const title = evt.data.title as string | undefined
            const { pendingContent, pendingReasoning, pendingSearch, messages } =
              get()
            const assistant: Message = {
              id: messageId,
              conversation_id: convId!,
              role: 'assistant',
              content: pendingContent,
              reasoning_content: pendingReasoning || null,
              finished: Boolean(evt.data.finished ?? true),
              created_at: new Date().toISOString(),
              search_results: pendingSearch.length ? pendingSearch : null,
            }
            set({
              messages: [...messages, assistant],
              pendingContent: '',
              pendingReasoning: '',
              pendingSearch: [],
              streamState: 'done',
              abortController: null,
              conversations: get().conversations.map((c) =>
                c.id === convId
                  ? {
                      ...c,
                      title: title || c.title,
                      updated_at: new Date().toISOString(),
                      last_message: pendingContent.slice(0, 80),
                    }
                  : c,
              ),
            })
            void get().loadConversations()
          } else if (evt.event === 'error') {
            set({
              streamState: 'error',
              errorMessage: String(evt.data.message || '生成失败'),
              abortController: null,
            })
            if (evt.data.rollback) {
              set((s) => ({
                messages: s.messages.filter((m) => m.id !== tempUser.id),
              }))
            } else if (get().pendingContent) {
              const { pendingContent, pendingReasoning, pendingSearch, messages } =
                get()
              set({
                messages: [
                  ...messages,
                  {
                    id: -Date.now(),
                    conversation_id: convId!,
                    role: 'assistant',
                    content: pendingContent,
                    reasoning_content: pendingReasoning || null,
                    finished: false,
                    created_at: new Date().toISOString(),
                    search_results: pendingSearch.length ? pendingSearch : null,
                  },
                ],
                pendingContent: '',
                pendingReasoning: '',
                pendingSearch: [],
              })
            }
          }
        },
        onError: (err) => {
          set({
            streamState: 'error',
            errorMessage: err.message,
            abortController: null,
          })
        },
        onDone: () => {
          const st = get().streamState
          if (st === 'streaming' || st === 'sending') {
            // 被 abort：固化已生成内容
            const {
              pendingContent,
              pendingReasoning,
              pendingSearch,
              messages,
            } = get()
            if (pendingContent || pendingReasoning) {
              set({
                messages: [
                  ...messages,
                  {
                    id: -Date.now(),
                    conversation_id: convId!,
                    role: 'assistant',
                    content: pendingContent || '(已停止生成)',
                    reasoning_content: pendingReasoning || null,
                    finished: false,
                    created_at: new Date().toISOString(),
                    search_results: pendingSearch.length
                      ? pendingSearch
                      : null,
                  },
                ],
                pendingContent: '',
                pendingReasoning: '',
                pendingSearch: [],
                streamState: 'stopped',
              })
            } else {
              set({ streamState: 'stopped' })
            }
          }
          set({ abortController: null })
        },
      },
    )

    set({ abortController: controller, streamState: 'streaming' })
  },

  regenerate: async (opts) => {
    const { messages, currentId } = get()
    if (!currentId || messages.length === 0) return
    const lastAssistantIdx = [...messages]
      .reverse()
      .findIndex((m) => m.role === 'assistant')
    if (lastAssistantIdx >= 0) {
      const realIdx = messages.length - 1 - lastAssistantIdx
      const msg = messages[realIdx]
      if (msg.id > 0) {
        try {
          await convApi.deleteMessage(msg.id)
        } catch {
          /* ignore */
        }
      }
      set({ messages: messages.slice(0, realIdx) })
    }
    const lastUser = [...get().messages].reverse().find((m) => m.role === 'user')
    if (!lastUser) return
    // 去掉这条 user 再重新发，避免重复落库
    set({ messages: get().messages.filter((m) => m.id !== lastUser.id) })
    if (lastUser.id > 0) {
      try {
        await convApi.deleteMessage(lastUser.id)
      } catch {
        /* ignore */
      }
    }
    await get().sendMessage(lastUser.content, opts)
  },
}))
