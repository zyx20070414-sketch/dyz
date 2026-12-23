import { useState, type ReactNode } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeHighlight from 'rehype-highlight'
import type { Components } from 'react-markdown'
import 'highlight.js/styles/github-dark.css'

function CodeBlock({
  className,
  children,
}: {
  className?: string
  children?: ReactNode
}) {
  const [copied, setCopied] = useState(false)
  const text = String(children ?? '').replace(/\n$/, '')
  const lang = /language-(\w+)/.exec(className || '')?.[1]

  const onCopy = async () => {
    await navigator.clipboard.writeText(text)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div className="group relative">
      <div className="absolute right-2 top-2 flex items-center gap-2 opacity-0 transition group-hover:opacity-100">
        {lang && (
          <span className="rounded bg-stone-700 px-1.5 py-0.5 text-[10px] uppercase text-stone-300">
            {lang}
          </span>
        )}
        <button
          type="button"
          onClick={onCopy}
          className="rounded bg-stone-700 px-2 py-0.5 text-[11px] text-stone-100 hover:bg-stone-600"
        >
          {copied ? '已复制' : '复制'}
        </button>
      </div>
      <code className={className}>{children}</code>
    </div>
  )
}

const components: Components = {
  pre({ children }) {
    return <pre>{children}</pre>
  },
  code({ className, children, ...props }) {
    const isBlock = Boolean(className?.includes('language-')) || String(children).includes('\n')
    if (isBlock) {
      return (
        <CodeBlock className={className}>{children}</CodeBlock>
      )
    }
    return (
      <code className={className} {...props}>
        {children}
      </code>
    )
  },
}

export function MarkdownRenderer({ content }: { content: string }) {
  return (
    <div className="markdown-body">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeHighlight]}
        components={components}
      >
        {content}
      </ReactMarkdown>
    </div>
  )
}
