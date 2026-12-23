import { useAuthStore } from '../stores/authStore'
import type { SseEvent } from '../types'

export type SseHandlers = {
  onEvent?: (event: SseEvent) => void
  onError?: (err: Error) => void
  onDone?: () => void
}

/**
 * 用 fetch + ReadableStream 读取 SSE（支持 POST body 与 Authorization）。
 * 返回 AbortController，调用 abort() 即可停止生成。
 */
export function streamSSE(
  path: string,
  body: unknown,
  handlers: SseHandlers = {},
): AbortController {
  const controller = new AbortController()
  const token = useAuthStore.getState().token

  ;(async () => {
    try {
      const resp = await fetch(`/api${path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      })

      if (!resp.ok || !resp.body) {
        const text = await resp.text()
        throw new Error(text || `HTTP ${resp.status}`)
      }

      const reader = resp.body.getReader()
      const decoder = new TextDecoder('utf-8')
      let buffer = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })

        let sep: number
        while ((sep = buffer.indexOf('\n\n')) >= 0) {
          const raw = buffer.slice(0, sep)
          buffer = buffer.slice(sep + 2)
          const evt = parseBlock(raw)
          if (!evt) continue
          handlers.onEvent?.(evt)
          if (evt.event === 'done' || evt.event === 'error') {
            handlers.onDone?.()
            return
          }
        }
      }
      handlers.onDone?.()
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        handlers.onDone?.()
        return
      }
      handlers.onError?.(err as Error)
      handlers.onDone?.()
    }
  })()

  return controller
}

function parseBlock(raw: string): SseEvent | null {
  let event = 'message'
  let dataStr = ''
  for (const line of raw.split('\n')) {
    if (line.startsWith('event:')) event = line.slice(6).trim()
    else if (line.startsWith('data:')) dataStr += line.slice(5).trim()
  }
  if (!dataStr) return null
  try {
    return { event, data: JSON.parse(dataStr) as Record<string, unknown> }
  } catch {
    return { event, data: { raw: dataStr } }
  }
}
