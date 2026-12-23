import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ApiError } from '../api/http'
import { useAuthStore } from '../stores/authStore'
import { AuthShell, Field } from './LoginPage'

export function RegisterPage() {
  const navigate = useNavigate()
  const register = useAuthStore((s) => s.register)
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (password.length < 8) {
      setError('密码至少 8 位')
      return
    }
    setLoading(true)
    try {
      await register(username.trim(), email.trim(), password)
      navigate('/chat')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '注册失败')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell title="注册" subtitle="创建账号开始对话">
      <form onSubmit={onSubmit} className="space-y-4">
        <Field
          label="用户名"
          value={username}
          onChange={setUsername}
          autoComplete="username"
        />
        <Field
          label="邮箱"
          type="email"
          value={email}
          onChange={setEmail}
          autoComplete="email"
        />
        <Field
          label="密码（≥8 位，含字母和数字）"
          type="password"
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
        />
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-xl bg-brand py-2.5 text-sm font-semibold text-white disabled:opacity-50"
        >
          {loading ? '注册中…' : '注册'}
        </button>
      </form>
      <p className="mt-4 text-center text-sm text-ink-muted">
        已有账号？{' '}
        <Link to="/login" className="text-brand hover:underline">
          登录
        </Link>
      </p>
    </AuthShell>
  )
}
