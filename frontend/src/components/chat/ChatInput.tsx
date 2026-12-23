import { useEffect, useRef, useState } from 'react'

export function ChatInput({
  disabled,
  streaming,
  deepThink,
  webSearch,
  model,
  models,
  onDeepThinkChange,
  onWebSearchChange,
  onModelChange,
  onSend,
  onStop,
}: {
  disabled?: boolean
  streaming?: boolean
  deepThink: boolean
  webSearch: boolean
  model: string
  models: { id: string; name: string }[]
  onDeepThinkChange: (v: boolean) => void
  onWebSearchChange: (v: boolean) => void
  onModelChange: (v: string) => void
  onSend: (text: string) => void
  onStop: () => void
}) {
  const [text, setText] = useState('')
  const ref = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`
  }, [text])

  const submit = () => {
    const v = text.trim()
    if (!v || disabled || streaming) return
    onSend(v)
    setText('')
  }

  return (
    <div className="border-t border-line bg-surface-2/80 p-3 backdrop-blur md:p-4">
      <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-2 pb-2">
        <select
          className="rounded-full border border-line bg-surface px-3 py-1.5 text-xs text-ink outline-none focus:border-brand"
          value={model}
          onChange={(e) => {
            const next = e.target.value
            onModelChange(next)
            onDeepThinkChange(next === 'deepseek-reasoner')
          }}
          disabled={streaming}
        >
          {models.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>

        <ToggleChip
          active={deepThink}
          label="深度思考"
          onClick={() => {
            const next = !deepThink
            onDeepThinkChange(next)
            onModelChange(next ? 'deepseek-reasoner' : 'deepseek-chat')
          }}
          disabled={streaming}
        />
        <ToggleChip
          active={webSearch}
          label="联网搜索"
          onClick={() => onWebSearchChange(!webSearch)}
          disabled={streaming}
        />
      </div>

      <div className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border border-line bg-surface px-3 py-2 shadow-sm focus-within:border-brand">
        <textarea
          ref={ref}
          rows={1}
          value={text}
          disabled={disabled}
          placeholder="输入消息，Enter 发送，Shift+Enter 换行"
          className="max-h-[180px] min-h-[44px] flex-1 resize-none bg-transparent py-2 text-sm text-ink outline-none placeholder:text-ink-muted"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              submit()
            }
          }}
        />
        {streaming ? (
          <button
            type="button"
            onClick={onStop}
            className="mb-1 rounded-full bg-stone-800 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700"
          >
            停止
          </button>
        ) : (
          <button
            type="button"
            onClick={submit}
            disabled={!text.trim() || disabled}
            className="mb-1 rounded-full bg-brand px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
          >
            发送
          </button>
        )}
      </div>
    </div>
  )
}

function ToggleChip({
  active,
  label,
  onClick,
  disabled,
}: {
  active: boolean
  label: string
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`rounded-full border px-3 py-1.5 text-xs transition ${
        active
          ? 'border-brand bg-brand-soft text-brand'
          : 'border-line bg-surface text-ink-muted hover:text-ink'
      }`}
    >
      {label}
    </button>
  )
}
