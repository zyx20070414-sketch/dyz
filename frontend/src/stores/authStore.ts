import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { User } from '../types'
import * as authApi from '../api/auth'

interface AuthState {
  token: string | null
  user: User | null
  setAuth: (token: string, user: User) => void
  logout: () => void
  login: (username: string, password: string) => Promise<void>
  register: (username: string, email: string, password: string) => Promise<void>
  refreshMe: () => Promise<void>
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      token: null,
      user: null,
      setAuth: (token, user) => set({ token, user }),
      logout: () => set({ token: null, user: null }),
      login: async (username, password) => {
        const res = await authApi.login({ username, password })
        set({ token: res.token, user: res.user })
      },
      register: async (username, email, password) => {
        const res = await authApi.register({ username, email, password })
        set({ token: res.token, user: res.user })
      },
      refreshMe: async () => {
        if (!get().token) return
        const user = await authApi.me()
        set({ user })
      },
    }),
    { name: 'ds-auth' },
  ),
)
