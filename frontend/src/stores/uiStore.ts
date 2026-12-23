import { create } from 'zustand'
import { persist } from 'zustand/middleware'

type Theme = 'light' | 'dark' | 'system'

interface UiState {
  theme: Theme
  sidebarOpen: boolean
  webSearch: boolean
  deepThink: boolean
  toast: string | null
  setTheme: (theme: Theme) => void
  setSidebarOpen: (open: boolean) => void
  toggleSidebar: () => void
  setWebSearch: (v: boolean) => void
  setDeepThink: (v: boolean) => void
  showToast: (msg: string) => void
  clearToast: () => void
  applyTheme: () => void
}

function resolveDark(theme: Theme) {
  if (theme === 'dark') return true
  if (theme === 'light') return false
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

export const useUiStore = create<UiState>()(
  persist(
    (set, get) => ({
      theme: 'system',
      sidebarOpen: true,
      webSearch: false,
      deepThink: false,
      toast: null,
      setTheme: (theme) => {
        set({ theme })
        get().applyTheme()
      },
      setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
      toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
      setWebSearch: (webSearch) => set({ webSearch }),
      setDeepThink: (deepThink) => set({ deepThink }),
      showToast: (toast) => {
        set({ toast })
        window.setTimeout(() => {
          if (get().toast === toast) set({ toast: null })
        }, 3200)
      },
      clearToast: () => set({ toast: null }),
      applyTheme: () => {
        const dark = resolveDark(get().theme)
        document.documentElement.classList.toggle('dark', dark)
      },
    }),
    {
      name: 'ds-ui',
      // 联网/深度思考不持久化，避免一直开着导致每句都乱搜
      partialize: (s) => ({
        theme: s.theme,
      }),
    },
  ),
)
