import type { SearchResult } from '../../types'

export function SearchSources({ results }: { results: SearchResult[] }) {
  if (!results.length) return null
  return (
    <div className="mb-3 rounded-xl border border-line bg-surface-2/80 p-3">
      <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">
        联网搜索来源
      </div>
      <ul className="space-y-2">
        {results.map((r, i) => (
          <li key={`${r.url}-${i}`} className="text-sm">
            {r.url ? (
              <a
                href={r.url}
                target="_blank"
                rel="noreferrer"
                className="font-medium text-brand hover:underline"
              >
                {i + 1}. {r.title || r.url}
              </a>
            ) : (
              <span className="font-medium text-brand">
                {i + 1}. {r.title || '参考信息'}
              </span>
            )}
            {r.snippet && (
              <p className="mt-0.5 line-clamp-2 text-xs text-ink-muted">
                {r.snippet}
              </p>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
