import { useStore } from '../store'
import { formatBytes } from '../utils/formatBytes'
import type { ResponseTab } from '../store/types'
import hljs from 'highlight.js/lib/core'
import json from 'highlight.js/lib/languages/json'
import xml from 'highlight.js/lib/languages/xml'
import css from 'highlight.js/lib/languages/css'
import javascript from 'highlight.js/lib/languages/javascript'
import { useCallback, useMemo, useState } from 'react'
import { JsonView } from './JsonView'

hljs.registerLanguage('json', json)
hljs.registerLanguage('xml', xml)
hljs.registerLanguage('css', css)
hljs.registerLanguage('javascript', javascript)

const MAX_PREVIEW_SIZE = 500_000 // 500KB

const TABS: { key: ResponseTab; label: string }[] = [
  { key: 'body', label: 'Body' },
  { key: 'headers', label: 'Headers' },
]

function detectLanguage(contentType: string): string | null {
  if (contentType.includes('json')) return 'json'
  if (contentType.includes('xml') || contentType.includes('html')) return 'xml'
  if (contentType.includes('css')) return 'css'
  if (contentType.includes('javascript') || contentType.includes('ecmascript')) return 'javascript'
  return null
}

export function ResponsePanel() {
  const response = useStore((s) => s.response)
  const isLoading = useStore((s) => s.isLoading)
  const error = useStore((s) => s.error)
  const responseTab = useStore((s) => s.responseTab)
  const setResponseTab = useStore((s) => s.setResponseTab)

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full text-text-secondary font-sans">
        <div className="flex items-center gap-3">
          <div className="w-4 h-4 border-2 border-accent border-t-transparent rounded-full animate-spin" />
          <span className="text-[12px]">Sending request...</span>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-full p-4">
        <div className="max-w-md text-center">
          <div className="text-error text-[12px] font-semibold mb-2 font-sans">Request failed</div>
          <div className="text-text-secondary text-[11px] font-mono bg-surface-raised rounded p-3">
            {error}
          </div>
        </div>
      </div>
    )
  }

  if (!response) {
    return (
      <div className="flex items-center justify-center h-full text-text-secondary font-sans">
        <div className="text-center">
          <div className="text-2xl mb-2 opacity-20">&#9776;</div>
          <div className="text-[12px]">Run a request to see the response</div>
          <div className="text-[10px] mt-1 opacity-50 font-mono">Cmd+Enter</div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full">
      {/* Status + Tabs bar */}
      <div className="flex items-center gap-2 px-2 py-1.5 border-b border-border bg-surface font-sans">
        <StatusBadge status={response.status} />
        <span className="text-text-secondary text-[11px] font-medium">
          {response.status_text}
        </span>
        <div className="flex items-center gap-1 ml-3">
          {TABS.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setResponseTab(tab.key)}
              className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                responseTab === tab.key
                  ? 'bg-accent/20 text-accent'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3 ml-auto font-mono text-[10px] text-text-secondary opacity-70">
          <span>{response.duration_ms}ms</span>
          <span>{formatBytes(response.size_bytes)}</span>
          <CopyButton text={response.body} />
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto p-3">
        {responseTab === 'body' && <BodyView body={response.body} headers={response.headers} />}
        {responseTab === 'headers' && <HeadersView headers={response.headers} />}
      </div>
    </div>
  )
}

function StatusBadge({ status }: { status: number }) {
  let color = 'bg-success/20 text-success'
  if (status >= 300 && status < 400) color = 'bg-warning/20 text-warning'
  if (status >= 400) color = 'bg-error/20 text-error'

  return (
    <span className={`px-2 py-0.5 rounded text-[11px] font-bold font-mono tabular-nums ${color}`}>
      {status}
    </span>
  )
}

function BodyView({ body, headers }: { body: string; headers: Record<string, string> }) {
  const contentType = headers['content-type'] ?? ''
  const language = detectLanguage(contentType)
  const tooLarge = body.length > MAX_PREVIEW_SIZE
  const canPreview = language !== null && !tooLarge
  const isJson = language === 'json'
  const [showRaw, setShowRaw] = useState(false)

  const parsedJson = useMemo(() => {
    if (!isJson || tooLarge) return undefined
    try {
      return JSON.parse(body)
    } catch {
      return undefined
    }
  }, [body, isJson, tooLarge])

  const highlighted = useMemo(() => {
    if (!canPreview || showRaw || isJson) return null
    return hljs.highlight(body, { language }).value
  }, [body, language, canPreview, showRaw, isJson])

  // JSON: interactive tree view with collapsing and path filtering
  if (parsedJson !== undefined && !showRaw) {
    return <JsonView data={parsedJson} onShowRaw={() => setShowRaw(true)} />
  }

  return (
    <div className="relative">
      {canPreview && (
        <button
          onClick={() => setShowRaw(!showRaw)}
          className="absolute top-0 right-0 px-2 py-0.5 rounded text-[10px] font-sans font-medium text-text-secondary hover:text-text-primary hover:bg-surface-raised transition-colors opacity-60 hover:opacity-100"
        >
          {showRaw ? 'Preview' : 'Raw'}
        </button>
      )}
      {highlighted ? (
        <pre className="text-[13px] leading-relaxed whitespace-pre-wrap break-all font-mono hljs-anvil">
          <code dangerouslySetInnerHTML={{ __html: highlighted }} />
        </pre>
      ) : (
        <pre className="text-[13px] leading-relaxed whitespace-pre-wrap break-all font-mono text-text-primary">
          {body}
        </pre>
      )}
    </div>
  )
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)

  const handleCopy = useCallback(() => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    })
  }, [text])

  return (
    <button
      onClick={handleCopy}
      className="px-1.5 py-0.5 rounded text-[10px] font-sans font-medium text-text-secondary hover:text-text-primary hover:bg-surface-raised transition-colors opacity-70 hover:opacity-100"
    >
      {copied ? 'Copied' : 'Copy'}
    </button>
  )
}

function HeadersView({ headers }: { headers: Record<string, string> }) {
  const entries = Object.entries(headers).sort(([a], [b]) => a.localeCompare(b))

  return (
    <div className="space-y-1.5">
      {entries.map(([key, value]) => (
        <div key={key} className="flex gap-2 text-[12px]">
          <span className="text-accent font-semibold font-sans shrink-0">{key}</span>
          <span className="text-text-primary break-all font-mono opacity-80">{value}</span>
        </div>
      ))}
    </div>
  )
}
