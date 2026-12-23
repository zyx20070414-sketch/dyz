import { useState } from 'react'
import { MarkdownRenderer } from '../markdown/MarkdownRenderer'

export function ReasoningBlock({
  content,
  streaming = false,
}: {
  content: string
  streaming?: boolean
}) {
  const [open, setOpen] = useState(true)
  if (!content) return null

  return (
    <div className="mb-3 overflow-hidden rounded-xl border border-dashed border-brand/40 bg-brand-soft/40">
      <button
        type="button"
        className="flex w-full items-center justify-between px-3 py-2 text-left text-sm font-medium text-brand"
        onClick={() => setOpen((v) => !v)}
      >
        <span className="flex items-center gap-2">
          <span className="inline-block h-2 w-2 rounded-full bg-brand" />
          深度思考
          {streaming && <span className="text-xs text-ink-muted">生成中…</span>}
        </span>
        <span className="text-xs text-ink-muted">{open ? '收起' : '展开'}</span>
      </button>
      {open && (
        <div className="border-t border-brand/20 px-3 py-2 text-ink-muted">
          <MarkdownRenderer content={content} />
        </div>
      )}
    </div>
  )
}
