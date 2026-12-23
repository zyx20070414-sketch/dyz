import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '../../stores/authStore'
import { useConvStore } from '../../stores/convStore'
import { useUiStore } from '../../stores/uiStore'
import { Avatar } from '../common/Avatar'
import { ConvList } from './ConvList'

export function Sidebar() {
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const logout = useAuthStore((s) => s.logout)
  const createConversation = useConvStore((s) => s.createConversation)
  const deepThink = useUiStore((s) => s.deepThink)
  const theme = useUiStore((s) => s.theme)
  const setTheme = useUiStore((s) => s.setTheme)
  const sidebarOpen = useUiStore((s) => s.sidebarOpen)
  const setSidebarOpen = useUiStore((s) => s.setSidebarOpen)

  const onNew = async () => {
    const model = deepThink ? 'deepseek-reasoner' : 'deepseek-chat'
    const conv = await createConversation(model)
    navigate(`/chat/${conv.id}`)
    if (window.innerWidth < 768) setSidebarOpen(false)
  }

  return (
    <>
      {sidebarOpen && (
        <button
          type="button"
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
          aria-label="关闭侧边栏"
          onClick={() => setSidebarOpen(false)}
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[280px] flex-col border-r border-line bg-surface-2/95 backdrop-blur transition-transform md:static md:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between gap-2 border-b border-line p-4">
          <div>
            <div className="font-display text-lg font-semibold tracking-tight text-ink">
              DeepSeek
            </div>
            <div className="text-[11px] text-ink-muted">Web Chat</div>
          </div>
          <button
            type="button"
            onClick={onNew}
            className="rounded-full bg-brand px-3 py-1.5 text-xs font-medium text-white hover:opacity-90"
          >
            新对话
          </button>
        </div>

        <div className="min-h-0 flex-1">
          <ConvList />
        </div>

        <div className="border-t border-line p-3">
          <div className="mb-2 flex gap-1">
            {(['light', 'dark', 'system'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTheme(t)}
                className={`flex-1 rounded-lg px-2 py-1 text-[11px] ${
                  theme === t
                    ? 'bg-brand-soft text-brand'
                    : 'text-ink-muted hover:bg-surface'
                }`}
              >
                {t === 'light' ? '浅色' : t === 'dark' ? '深色' : '系统'}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 rounded-xl bg-surface px-2 py-2">
            <Avatar name={user?.username || '?'} size={28} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium">{user?.username}</div>
              <div className="truncate text-[11px] text-ink-muted">{user?.email}</div>
            </div>
            <button
              type="button"
              className="text-xs text-ink-muted hover:text-ink"
              onClick={() => {
                logout()
                navigate('/login')
              }}
            >
              退出
            </button>
          </div>
        </div>
      </aside>
    </>
  )
}
