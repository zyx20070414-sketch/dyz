import { http } from './http'
import type { TokenResponse, User } from '../types'

export function register(data: {
  username: string
  email: string
  password: string
}) {
  return http<TokenResponse>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export function login(data: { username: string; password: string }) {
  return http<TokenResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export function me() {
  return http<User>('/auth/me')
}
