import { useState, useEffect, useRef, useMemo } from 'react'
import { useStore } from '../store'
import type { HistoryEntry } from '../store/types'

interface HistoryPanelProps {
  onClose: () => void
  onSelectEntry: (entry: HistoryEntry) => void
}

export function HistoryPanel({ onClose, onSelectEntry }: HistoryPanelProps) {
  const history = useStore((s) => s.history)
  const [search, setSearch] = useState('')
  const [selectedIdx, setSelectedIdx] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const modalRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  const filtered = useMemo(() => {
    if (!search.trim()) return history
    const q = search.toLowerCase()
    return history.filter(
      (e) =>
        (e.name ?? '').toLowerCase().includes(q) ||
        e.method.toLowerCase().includes(q) ||
        e.url.toLowerCase().includes(q) ||
        String(e.response.status).includes(q),
    )
  }, [history, search])

  const grouped = useMemo(() => {
    const map = new Map<string, HistoryEntry[]>()
    for (const entry of filtered) {
      const group = map.get(entry.requestIdentity) ?? []
      group.push(entry)
      map.set(entry.requestIdentity, group)
    }
    return map
  }, [filtered])

  const flatList = filtered

  useEffect(() => {
    setSelectedIdx(0)
  }, [search])

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        setSelectedIdx((i) => Math.min(i + 1, flatList.length - 1))
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setSelectedIdx((i) => Math.max(i - 1, 0))
      } else if (e.key === 'Enter' && flatList[selectedIdx]) {
        onSelectEntry(flatList[selectedIdx])
      } else if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && document.activeElement !== inputRef.current) {
        inputRef.current?.focus()
      }
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [onClose, onSelectEntry, flatList, selectedIdx])

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (modalRef.current && !modalRef.current.contains(e.target as Node)) {
        onClose()
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm animate-fade-in">
      <div
        ref={modalRef}
        className="w-[540px] max-h-[70vh] bg-surface-raised border border-border rounded-lg shadow-2xl shadow-black/50 flex flex-col overflow-hidden animate-scale-in"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border font-sans">
          <h2 className="text-[12px] font-semibold text-text-primary">History</h2>
          <button
            onClick={onClose}
            className="text-text-secondary hover:text-text-primary text-[14px] leading-none transition-colors"
          >
            &times;
          </button>
        </div>

        {/* Search */}
        <div className="px-3 py-2 border-b border-border">
          <input
            ref={inputRef}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter history..."
            spellCheck={false}
            className="w-full bg-surface border border-border rounded px-3 py-1.5 text-[11px] font-mono text-text-primary placeholder:text-text-secondary/40 outline-none focus:border-accent/50 transition-colors"
          />
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto">
          {history.length === 0 ? (
            <div className="flex items-center justify-center h-32 text-text-secondary text-[11px] font-sans">
              No history yet
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex items-center justify-center h-32 text-text-secondary text-[11px] font-sans">
              No matches
            </div>
          ) : (
            Array.from(grouped.entries()).map(([identity, entries]) => (
              <div key={identity}>
                <div className="px-4 pt-3 pb-1 text-[10px] font-sans font-semibold text-text-secondary uppercase tracking-wider truncate">
                  {identity}
                </div>
                {entries.map((entry) => {
                  const flatIdx = flatList.indexOf(entry)
                  const isSelected = flatIdx === selectedIdx
                  return (
                    <button
                      key={entry.id}
                      onClick={() => onSelectEntry(entry)}
                      onMouseEnter={() => setSelectedIdx(flatIdx)}
                      className={`w-full flex items-center gap-2.5 px-4 py-1.5 text-[11px] transition-colors ${
                        isSelected ? 'bg-accent/8' : 'hover:bg-surface'
                      }`}
                    >
                      <span className={`font-bold text-[10px] font-mono w-[42px] shrink-0 text-left ${methodColorClass(entry.method)}`}>
                        {entry.method}
                      </span>
                      <span className="text-text-primary truncate flex-1 text-left font-mono text-[11px]">
                        {truncatePath(entry.url)}
                      </span>
                      <StatusBadge status={entry.response.status} />
                      <span className="text-text-secondary opacity-50 text-[10px] font-mono tabular-nums w-[44px] text-right">
                        {entry.response.duration_ms}ms
                      </span>
                      <span className="text-text-secondary opacity-40 text-[10px] font-sans w-[52px] text-right">
                        {relativeTime(entry.timestamp)}
                      </span>
                    </button>
                  )
                })}
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2 border-t border-border font-sans text-[10px] text-text-secondary">
          <kbd className="px-1 py-0.5 bg-surface rounded border border-border text-[9px]">Esc</kbd> close
          &nbsp;&middot;&nbsp;
          <kbd className="px-1 py-0.5 bg-surface rounded border border-border text-[9px]">↑↓</kbd> navigate
          &nbsp;&middot;&nbsp;
          <kbd className="px-1 py-0.5 bg-surface rounded border border-border text-[9px]">Enter</kbd> load
        </div>
      </div>
    </div>
  )
}

function StatusBadge({ status }: { status: number }) {
  let color = 'bg-success/20 text-success'
  if (status >= 300 && status < 400) color = 'bg-warning/20 text-warning'
  if (status >= 400) color = 'bg-error/20 text-error'

  return (
    <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold font-mono tabular-nums ${color}`}>
      {status}
    </span>
  )
}

function methodColorClass(method: string): string {
  switch (method) {
    case 'GET': return 'text-success'
    case 'POST': return 'text-warning'
    case 'PUT': return 'text-accent'
    case 'PATCH': return 'text-accent-secondary'
    case 'DELETE': return 'text-error'
    default: return 'text-text-secondary'
  }
}

function truncatePath(url: string): string {
  try {
    const u = new URL(url)
    return u.pathname === '/' ? u.host : u.host + u.pathname
  } catch {
    return url.length > 40 ? url.slice(0, 40) + '...' : url
  }
}

function relativeTime(ts: number): string {
  const diff = Date.now() - ts
  if (diff < 60_000) return 'just now'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`
  return `${Math.floor(diff / 86_400_000)}d ago`
}
