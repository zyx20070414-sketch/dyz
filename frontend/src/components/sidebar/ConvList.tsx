import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useConvStore } from '../../stores/convStore'
import { relativeTime } from '../../utils/time'

export function ConvList() {
  const navigate = useNavigate()
  const conversations = useConvStore((s) => s.conversations)
  const currentId = useConvStore((s) => s.currentId)
  const loadConversations = useConvStore((s) => s.loadConversations)
  const renameConversation = useConvStore((s) => s.renameConversation)
  const pinConversation = useConvStore((s) => s.pinConversation)
  const removeConversation = useConvStore((s) => s.removeConversation)
  const loadingList = useConvStore((s) => s.loadingList)

  const [keyword, setKeyword] = useState('')
  const [menuId, setMenuId] = useState<number | null>(null)

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadConversations(keyword.trim() || undefined)
    }, 280)
    return () => window.clearTimeout(t)
  }, [keyword, loadConversations])

  const sorted = useMemo(
    () =>
      [...conversations].sort((a, b) => {
        if (a.is_pinned !== b.is_pinned) return Number(b.is_pinned) - Number(a.is_pinned)
        return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
      }),
    [conversations],
  )

  return (
    <div className="flex h-full flex-col">
      <div className="p-3">
        <input
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder="搜索会话…"
          className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-brand"
        />
      </div>

      <div className="flex-1 overflow-y-auto px-2 pb-3">
        {loadingList && sorted.length === 0 && (
          <p className="px-2 py-4 text-center text-xs text-ink-muted">加载中…</p>
        )}
        {!loadingList && sorted.length === 0 && (
          <p className="px-2 py-4 text-center text-xs text-ink-muted">暂无会话</p>
        )}
        {sorted.map((c) => (
          <div
            key={c.id}
            className={`group relative mb-1 rounded-xl px-3 py-2 transition ${
              currentId === c.id
                ? 'bg-brand-soft text-brand'
                : 'hover:bg-surface'
            }`}
          >
            <button
              type="button"
              className="w-full text-left"
              onClick={() => navigate(`/chat/${c.id}`)}
            >
              <div className="flex items-center gap-1">
                {c.is_pinned && <span className="text-[10px]">📌</span>}
                <span className="truncate text-sm font-medium text-ink">
                  {c.title}
                </span>
              </div>
              <div className="mt-0.5 truncate text-[11px] text-ink-muted">
                {c.last_message || relativeTime(c.updated_at)}
              </div>
            </button>

            <button
              type="button"
              className="absolute right-2 top-2 rounded px-1 text-xs text-ink-muted opacity-0 hover:bg-surface-2 group-hover:opacity-100"
              onClick={() => setMenuId(menuId === c.id ? null : c.id)}
            >
              ⋯
            </button>

            {menuId === c.id && (
              <div className="absolute right-2 top-8 z-20 w-28 overflow-hidden rounded-lg border border-line bg-surface-2 shadow-lg">
                <MenuBtn
                  label="重命名"
                  onClick={async () => {
                    const title = window.prompt('新标题', c.title)
                    setMenuId(null)
                    if (title?.trim()) await renameConversation(c.id, title.trim())
                  }}
                />
                <MenuBtn
                  label={c.is_pinned ? '取消置顶' : '置顶'}
                  onClick={async () => {
                    setMenuId(null)
                    await pinConversation(c.id, !c.is_pinned)
                  }}
                />
                <MenuBtn
                  label="删除"
                  danger
                  onClick={async () => {
                    setMenuId(null)
                    if (window.confirm('确定删除该会话？')) {
                      await removeConversation(c.id)
                      if (currentId === c.id) navigate('/chat')
                    }
                  }}
                />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

function MenuBtn({
  label,
  onClick,
  danger,
}: {
  label: string
  onClick: () => void
  danger?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`block w-full px-3 py-2 text-left text-xs hover:bg-surface ${
        danger ? 'text-red-600' : 'text-ink'
      }`}
    >
      {label}
    </button>
  )
}
