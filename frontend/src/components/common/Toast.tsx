import { useUiStore } from '../../stores/uiStore'

export function Toast() {
  const toast = useUiStore((s) => s.toast)
  const clearToast = useUiStore((s) => s.clearToast)
  if (!toast) return null
  return (
    <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 animate-fadeIn">
      <div className="flex items-center gap-3 rounded-full border border-line bg-surface-2 px-4 py-2 shadow-lg">
        <span className="text-sm text-ink">{toast}</span>
        <button
          type="button"
          className="text-ink-muted hover:text-ink"
          onClick={clearToast}
        >
          ✕
        </button>
      </div>
    </div>
  )
}
