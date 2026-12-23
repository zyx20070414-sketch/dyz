import { useState } from 'react'
import type { Message } from '../../types'
import { MarkdownRenderer } from '../markdown/MarkdownRenderer'
import { ReasoningBlock } from './ReasoningBlock'
import { SearchSources } from './SearchSources'

export function MessageBubble({
  message,
  streaming = false,
}: {
  message: Message
  streaming?: boolean
}) {
  const [copied, setCopied] = useState(false)
  const isUser = message.role === 'user'

  const onCopy = async () => {
    await navigator.clipboard.writeText(message.content)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div
      className={`animate-fadeIn flex w-full ${isUser ? 'justify-end' : 'justify-start'}`}
    >
      <div
        className={`group relative max-w-[min(780px,92%)] rounded-2xl px-4 py-3 shadow-sm ${
          isUser
            ? 'bg-[var(--bubble-user)] text-white'
            : 'border border-line bg-[var(--bubble-assistant)] text-ink'
        }`}
      >
        {!isUser && message.search_results?.length ? (
          <SearchSources results={message.search_results} />
        ) : null}
        {!isUser && message.reasoning_content ? (
          <ReasoningBlock
            content={message.reasoning_content}
            streaming={streaming && !message.content}
          />
        ) : null}

        {isUser ? (
          <div className="whitespace-pre-wrap text-[15px] leading-7">
            {message.content}
          </div>
        ) : (
          <MarkdownRenderer content={message.content || (streaming ? '' : '')} />
        )}

        {streaming && (
          <span className="ml-0.5 inline-block h-4 w-1.5 animate-blink bg-brand align-middle" />
        )}

        {!isUser && !streaming && message.content && (
          <button
            type="button"
            onClick={onCopy}
            className="absolute -bottom-7 left-0 text-xs text-ink-muted opacity-0 transition group-hover:opacity-100 hover:text-ink"
          >
            {copied ? '已复制' : '复制'}
            {!message.finished && ' · 未完成'}
          </button>
        )}
      </div>
    </div>
  )
}
