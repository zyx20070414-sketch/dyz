import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { listModels } from '../api/convs'
import { ChatInput } from '../components/chat/ChatInput'
import { MessageBubble } from '../components/chat/MessageBubble'
import { ReasoningBlock } from '../components/chat/ReasoningBlock'
import { SearchSources } from '../components/chat/SearchSources'
import { MarkdownRenderer } from '../components/markdown/MarkdownRenderer'
import { Sidebar } from '../components/sidebar/Sidebar'
import { Toast } from '../components/common/Toast'
import { useAutoScroll } from '../hooks/useAutoScroll'
import { useConvStore } from '../stores/convStore'
import { useUiStore } from '../stores/uiStore'
import type { Message, ModelInfo } from '../types'

export function ChatPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const selectConversation = useConvStore((s) => s.selectConversation)
  const loadConversations = useConvStore((s) => s.loadConversations)
  const createConversation = useConvStore((s) => s.createConversation)
  const sendMessage = useConvStore((s) => s.sendMessage)
  const stopStreaming = useConvStore((s) => s.stopStreaming)
  const regenerate = useConvStore((s) => s.regenerate)
  const updateModel = useConvStore((s) => s.updateModel)
  const currentId = useConvStore((s) => s.currentId)
  const messages = useConvStore((s) => s.messages)
  const conversations = useConvStore((s) => s.conversations)
  const streamState = useConvStore((s) => s.streamState)
  const pendingContent = useConvStore((s) => s.pendingContent)
  const pendingReasoning = useConvStore((s) => s.pendingReasoning)
  const pendingSearch = useConvStore((s) => s.pendingSearch)
  const errorMessage = useConvStore((s) => s.errorMessage)
  const loadingMessages = useConvStore((s) => s.loadingMessages)

  const deepThink = useUiStore((s) => s.deepThink)
  const setDeepThink = useUiStore((s) => s.setDeepThink)
  const webSearch = useUiStore((s) => s.webSearch)
  const setWebSearch = useUiStore((s) => s.setWebSearch)
  const setSidebarOpen = useUiStore((s) => s.setSidebarOpen)
  const showToast = useUiStore((s) => s.showToast)

  const [models, setModels] = useState<ModelInfo[]>([
    { id: 'deepseek-chat', name: 'DeepSeek Chat', description: '' },
    { id: 'deepseek-reasoner', name: 'DeepSeek Reasoner', description: '' },
  ])

  const current = conversations.find((c) => c.id === currentId)
  const model = current?.model || (deepThink ? 'deepseek-reasoner' : 'deepseek-chat')
  const streaming = streamState === 'streaming' || streamState === 'sending'

  const { ref, showJump, jumpToBottom } = useAutoScroll([
    messages,
    pendingContent,
    pendingReasoning,
  ])

  useEffect(() => {
    void listModels()
      .then(setModels)
      .catch(() => undefined)
    void loadConversations()
  }, [loadConversations])

  useEffect(() => {
    if (errorMessage) showToast(errorMessage)
  }, [errorMessage, showToast])

  useEffect(() => {
    const nextId = id ? Number(id) : null
    if (id && Number.isNaN(nextId)) {
      navigate('/chat')
      return
    }
    if (nextId !== currentId) {
      void selectConversation(nextId)
    }
  }, [id, currentId, selectConversation, navigate])

  const pendingMessage: Message | null = useMemo(() => {
    if (!streaming && !pendingContent && !pendingReasoning) return null
    if (!pendingContent && !pendingReasoning && pendingSearch.length === 0) {
      return null
    }
    return {
      id: -1,
      conversation_id: currentId || 0,
      role: 'assistant',
      content: pendingContent,
      reasoning_content: pendingReasoning || null,
      finished: false,
      created_at: new Date().toISOString(),
      search_results: pendingSearch.length ? pendingSearch : null,
    }
  }, [
    streaming,
    pendingContent,
    pendingReasoning,
    pendingSearch,
    currentId,
  ])

  const onSend = async (text: string) => {
    let cid = currentId
    if (cid == null) {
      const conv = await createConversation(model)
      cid = conv.id
      navigate(`/chat/${cid}`, { replace: true })
    }
    await sendMessage(text, { model, webSearch })
  }

  const onModelChange = async (next: string) => {
    setDeepThink(next === 'deepseek-reasoner')
    if (currentId) await updateModel(currentId, next)
  }

  return (
    <div className="flex h-full">
      <Sidebar />
      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b border-line bg-surface-2/70 px-4 py-3 backdrop-blur">
          <button
            type="button"
            className="rounded-lg border border-line px-2 py-1 text-sm md:hidden"
            onClick={() => setSidebarOpen(true)}
          >
            菜单
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-display text-base font-semibold">
              {current?.title || '新对话'}
            </h1>
            <p className="text-[11px] text-ink-muted">
              {model}
              {deepThink ? ' · 深度思考' : ''}
              {webSearch ? ' · 联网搜索' : ''}
            </p>
          </div>
          {messages.some((m) => m.role === 'assistant') && !streaming && (
            <button
              type="button"
              className="rounded-full border border-line px-3 py-1 text-xs text-ink-muted hover:text-ink"
              onClick={() => void regenerate({ model, webSearch })}
            >
              重新生成
            </button>
          )}
        </header>

        <div ref={ref} className="relative flex-1 overflow-y-auto px-3 py-6 md:px-6">
          <div className="mx-auto flex max-w-3xl flex-col gap-6 pb-8">
            {!loadingMessages && messages.length === 0 && !pendingMessage && (
              <EmptyHint />
            )}
            {loadingMessages && (
              <p className="text-center text-sm text-ink-muted">加载消息…</p>
            )}
            {messages.map((m) => (
              <MessageBubble key={m.id} message={m} />
            ))}
            {streaming && !pendingMessage && (
              <div className="text-sm text-ink-muted">正在思考…</div>
            )}
            {pendingMessage && (
              <div className="animate-fadeIn flex justify-start">
                <div className="max-w-[min(780px,92%)] rounded-2xl border border-line bg-[var(--bubble-assistant)] px-4 py-3 shadow-sm">
                  {pendingSearch.length > 0 && (
                    <SearchSources results={pendingSearch} />
                  )}
                  {pendingReasoning && (
                    <ReasoningBlock content={pendingReasoning} streaming />
                  )}
                  {pendingContent ? (
                    <MarkdownRenderer content={pendingContent} />
                  ) : null}
                  {streaming && (
                    <span className="ml-0.5 inline-block h-4 w-1.5 animate-blink bg-brand align-middle" />
                  )}
                </div>
              </div>
            )}
          </div>

          {showJump && (
            <button
              type="button"
              onClick={jumpToBottom}
              className="sticky bottom-4 left-1/2 z-10 -translate-x-1/2 rounded-full border border-line bg-surface-2 px-3 py-1.5 text-xs shadow"
            >
              回到底部
            </button>
          )}
        </div>

        <ChatInput
          streaming={streaming}
          deepThink={deepThink}
          webSearch={webSearch}
          model={model}
          models={models}
          onDeepThinkChange={setDeepThink}
          onWebSearchChange={setWebSearch}
          onModelChange={(v) => void onModelChange(v)}
          onSend={(t) => void onSend(t)}
          onStop={stopStreaming}
        />
      </main>
      <Toast />
    </div>
  )
}

function EmptyHint() {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <div className="font-display text-3xl font-bold text-ink">DeepSeek</div>
      <p className="mt-3 text-sm text-ink-muted">
        开始一段新对话。可开启深度思考与联网搜索，回答支持 Markdown 流式渲染。
      </p>
    </div>
  )
}
