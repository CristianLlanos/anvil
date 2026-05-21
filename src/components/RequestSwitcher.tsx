import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import type { ParsedRequest } from '../store/types'

interface RequestSwitcherProps {
  requests: ParsedRequest[]
  activeIndex: number
  onSelect: (index: number) => void
  onClose: () => void
}

function methodColor(method: string): string {
  switch (method) {
    case 'GET': return 'text-success'
    case 'POST': return 'text-warning'
    case 'PUT': return 'text-accent'
    case 'PATCH': return 'text-accent-secondary'
    case 'DELETE': return 'text-error'
    default: return 'text-text-secondary'
  }
}

function truncateUrl(url: string): string {
  try {
    const u = new URL(url)
    return u.pathname === '/' ? u.host : u.host + u.pathname
  } catch {
    return url.length > 50 ? url.slice(0, 50) + '...' : url
  }
}

// Fuzzy matching: all chars must appear in order, scores by quality
function fuzzyScore(query: string, text: string): number | null {
  const q = query.toLowerCase()
  const t = text.toLowerCase()

  // Exact substring match — best score
  const substringIdx = t.indexOf(q)
  if (substringIdx !== -1) {
    let score = 1000 - substringIdx
    // Bonus for matching at word start
    if (substringIdx === 0 || /[\s\-_./]/.test(t[substringIdx - 1])) score += 500
    return score
  }

  // Fuzzy: all chars must appear in order
  let qi = 0
  let score = 0
  let consecutive = 0
  let lastMatchIdx = -2

  for (let ti = 0; ti < t.length && qi < q.length; ti++) {
    if (t[ti] === q[qi]) {
      // Consecutive bonus
      consecutive = ti === lastMatchIdx + 1 ? consecutive + 1 : 1
      score += consecutive * 10

      // Word-start bonus
      if (ti === 0 || /[\s\-_./]/.test(t[ti - 1])) score += 20

      lastMatchIdx = ti
      qi++
    }
  }

  return qi === q.length ? score : null
}

export function RequestSwitcher({ requests, activeIndex, onSelect, onClose }: RequestSwitcherProps) {
  const [filter, setFilter] = useState('')
  const [selectedIndex, setSelectedIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const filtered = useMemo(() => {
    const items = requests.map((req, i) => ({ req, i }))
    const q = filter.trim()
    if (!q) return items

    return items
      .map((item) => {
        const searchText = [
          item.req.method,
          item.req.name ?? '',
          item.req.url,
        ].join(' ')
        const score = fuzzyScore(q, searchText)
        return { ...item, score }
      })
      .filter((item) => item.score !== null)
      .sort((a, b) => b.score! - a.score!)
  }, [requests, filter])

  // Reset selection when filter changes
  useEffect(() => {
    setSelectedIndex(0)
  }, [filter])

  // Focus input on mount + redirect printable keys
  useEffect(() => {
    inputRef.current?.focus()
    const handler = (e: KeyboardEvent) => {
      if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && document.activeElement !== inputRef.current) {
        inputRef.current?.focus()
      }
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [])

  // Scroll selected into view
  useEffect(() => {
    if (!listRef.current) return
    const el = listRef.current.children[selectedIndex] as HTMLElement | undefined
    el?.scrollIntoView({ block: 'nearest' })
  }, [selectedIndex])

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (filtered.length === 0 && e.key !== 'Escape') return

      switch (e.key) {
        case 'Escape':
          e.preventDefault()
          onClose()
          break
        case 'ArrowDown':
          e.preventDefault()
          setSelectedIndex((prev) => (prev + 1) % filtered.length)
          break
        case 'ArrowUp':
          e.preventDefault()
          setSelectedIndex((prev) => (prev - 1 + filtered.length) % filtered.length)
          break
        case 'Enter':
          e.preventDefault()
          if (filtered[selectedIndex]) {
            onSelect(filtered[selectedIndex].i)
            onClose()
          }
          break
      }
    },
    [filtered, selectedIndex, onSelect, onClose],
  )

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex justify-center pt-[15vh]" onClick={onClose}>
      <div
        className="w-full max-w-md h-fit bg-surface-raised border border-border rounded-lg shadow-xl shadow-black/40 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        {/* Header */}
        <div className="px-3 pt-3 pb-2">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-sans font-medium text-text-secondary uppercase tracking-wider">
              Switch Request
            </span>
            <span className="text-[10px] font-mono text-text-secondary opacity-40">
              {filtered.length} of {requests.length}
            </span>
          </div>
          <input
            ref={inputRef}
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter requests..."
            spellCheck={false}
            className="w-full bg-surface border border-border rounded px-2.5 py-1.5 text-[12px] font-mono text-text-primary placeholder:text-text-secondary/40 outline-none focus:border-accent/50 transition-colors"
          />
        </div>

        {/* List */}
        <div ref={listRef} className="max-h-[40vh] overflow-y-auto py-1">
          {filtered.length === 0 ? (
            <div className="px-3 py-4 text-center text-[11px] font-sans text-text-secondary">
              No matching requests
            </div>
          ) : (
            filtered.map(({ req, i }, idx) => (
              <button
                key={i}
                onClick={() => {
                  onSelect(i)
                  onClose()
                }}
                onMouseEnter={() => setSelectedIndex(idx)}
                className={`w-full text-left px-3 py-2 flex items-center gap-2.5 transition-colors ${
                  idx === selectedIndex
                    ? 'bg-accent/15'
                    : 'hover:bg-surface'
                }`}
              >
                <span className={`${methodColor(req.method)} font-mono font-bold text-[10px] w-[42px] shrink-0`}>
                  {req.method}
                </span>
                <div className="flex flex-col min-w-0 flex-1">
                  <span className={`text-[12px] font-sans truncate ${
                    i === activeIndex ? 'text-accent font-medium' : 'text-text-primary'
                  }`}>
                    {req.name ?? truncateUrl(req.url)}
                  </span>
                  {req.name && (
                    <span className="text-[10px] font-mono text-text-secondary opacity-50 truncate">
                      {truncateUrl(req.url)}
                    </span>
                  )}
                </div>
                {i === activeIndex && (
                  <span className="w-1.5 h-1.5 rounded-full bg-accent shrink-0" />
                )}
              </button>
            ))
          )}
        </div>

        {/* Footer hints */}
        <div className="px-3 py-2 border-t border-border flex items-center gap-4 text-[10px] font-sans text-text-secondary opacity-50">
          <span>&#8593;&#8595; navigate</span>
          <span>&#8629; switch</span>
          <span>esc close</span>
        </div>
      </div>
    </div>
  )
}
