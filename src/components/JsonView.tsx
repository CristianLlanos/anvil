import { useState, useCallback, useMemo } from 'react'
import { useStore } from '../store'

interface JsonViewProps {
  data: unknown
  onShowRaw?: () => void
  filter?: string
  onFilterChange?: (filter: string) => void
}

export function JsonView({ data, onShowRaw, filter: filterProp, onFilterChange }: JsonViewProps) {
  const storeFilter = useStore((s) => s.responseFilter)
  const storeSetFilter = useStore((s) => s.setResponseFilter)
  const filter = filterProp ?? storeFilter
  const setFilter = onFilterChange ?? storeSetFilter
  const [collapsedPaths, setCollapsedPaths] = useState<Set<string>>(new Set())

  const toggle = useCallback((path: string) => {
    setCollapsedPaths((prev) => {
      const next = new Set(prev)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })
  }, [])

  const collapseAll = useCallback(() => {
    const paths = new Set<string>()
    function walk(val: unknown, path: string) {
      if (val && typeof val === 'object') {
        paths.add(path)
        if (Array.isArray(val)) {
          val.forEach((v, i) => walk(v, `${path}[${i}]`))
        } else {
          Object.keys(val as Record<string, unknown>).forEach((k) =>
            walk((val as Record<string, unknown>)[k], `${path}.${k}`),
          )
        }
      }
    }
    walk(data, '$')
    setCollapsedPaths(paths)
  }, [data])

  const expandAll = useCallback(() => {
    setCollapsedPaths(new Set())
  }, [])

  const filtered = useMemo(() => {
    if (!filter.trim()) return data
    return resolveJsonPath(data, filter.trim())
  }, [data, filter])

  return (
    <div className="flex flex-col gap-2">
      {/* Filter bar */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <span className="absolute left-2 top-1/2 -translate-y-1/2 text-text-secondary text-[10px] font-mono opacity-50">$</span>
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder=".path.to.field"
            spellCheck={false}
            className="w-full bg-surface border border-border rounded pl-5 pr-2 py-1 text-[11px] font-mono text-text-primary placeholder:text-text-secondary/40 outline-none focus:border-accent/50 transition-colors"
          />
        </div>
        <button
          onClick={collapseAll}
          className="px-1.5 py-1 rounded text-[10px] font-sans font-medium text-text-secondary hover:text-text-primary hover:bg-surface-raised transition-colors opacity-60 hover:opacity-100"
          title="Collapse all"
        >
          &#x25B6;&#x25B6;
        </button>
        <button
          onClick={expandAll}
          className="px-1.5 py-1 rounded text-[10px] font-sans font-medium text-text-secondary hover:text-text-primary hover:bg-surface-raised transition-colors opacity-60 hover:opacity-100"
          title="Expand all"
        >
          &#x25BC;&#x25BC;
        </button>
        {onShowRaw && (
          <button
            onClick={onShowRaw}
            className="px-2 py-1 rounded text-[10px] font-sans font-medium text-text-secondary hover:text-text-primary hover:bg-surface-raised transition-colors opacity-60 hover:opacity-100"
          >
            Raw
          </button>
        )}
      </div>

      {/* Tree */}
      <pre className="text-[13px] leading-[1.6] font-mono whitespace-pre-wrap m-0">
        {filtered === undefined ? (
          <span className="text-text-secondary text-[11px] font-sans italic">No match for path</span>
        ) : (
          <JsonNode value={filtered} path="$" depth={0} collapsed={collapsedPaths} onToggle={toggle} />
        )}
      </pre>
    </div>
  )
}

interface JsonNodeProps {
  value: unknown
  path: string
  depth: number
  collapsed: Set<string>
  onToggle: (path: string) => void
  inline?: boolean
}

function JsonNode({ value, path, depth, collapsed, onToggle, inline }: JsonNodeProps) {
  if (value === null) return <span className="text-accent-secondary">null</span>
  if (typeof value === 'boolean') return <span className="text-accent-secondary">{String(value)}</span>
  if (typeof value === 'number') return <span className="text-warning">{String(value)}</span>
  if (typeof value === 'string') return <span className="text-success">&quot;{value}&quot;</span>

  const isArray = Array.isArray(value)
  const entries = isArray
    ? (value as unknown[]).map((v, i) => [String(i), v] as const)
    : Object.entries(value as Record<string, unknown>)
  const isCollapsed = collapsed.has(path)
  const open = isArray ? '[' : '{'
  const close = isArray ? ']' : '}'
  const indent = '  '.repeat(depth)
  const childIndent = '  '.repeat(depth + 1)

  if (entries.length === 0) {
    return <span className="text-text-secondary">{open}{close}</span>
  }

  const countHint = isArray ? <span className="text-text-secondary opacity-30 text-[11px]"> {entries.length} items</span> : null

  if (isCollapsed) {
    return (
      <span
        onClick={() => onToggle(path)}
        className="cursor-pointer select-none"
      >
        <span className="text-text-secondary">{open}</span>
        <span className="text-text-secondary opacity-40 hover:opacity-80"> &hellip; </span>
        {countHint}
        <span className="text-text-secondary">{close}</span>
      </span>
    )
  }

  return (
    <>
      <span
        onClick={() => onToggle(path)}
        className="text-text-secondary cursor-pointer select-none hover:text-accent"
      >{open}</span>
      {countHint}
      {'\n'}
      {entries.map(([key, val], i) => {
        const childPath = isArray ? `${path}[${key}]` : `${path}.${key}`
        const comma = i < entries.length - 1 ? ',' : ''
        return (
          <span key={key}>
            {childIndent}
            {!isArray && (
              <>
                <span className="text-accent">&quot;{key}&quot;</span>
                <span className="text-text-secondary">: </span>
              </>
            )}
            <JsonNode value={val} path={childPath} depth={depth + 1} collapsed={collapsed} onToggle={onToggle} inline />
            {comma && <span className="text-text-secondary">{comma}</span>}
            {'\n'}
          </span>
        )
      })}
      {indent}
      <span
        onClick={() => onToggle(path)}
        className="text-text-secondary cursor-pointer select-none hover:text-accent"
      >{close}</span>
    </>
  )
}

type Segment =
  | { type: 'key'; value: string }
  | { type: 'filter'; field: string; op: string; value: string }

function resolveJsonPath(data: unknown, path: string): unknown {
  let p = path
  if (p.startsWith('$.')) p = p.slice(2)
  else if (p.startsWith('$')) p = p.slice(1)
  if (p.startsWith('.')) p = p.slice(1)
  if (!p) return data

  let projection: string[] | null = null
  const braceIdx = p.indexOf('{')
  if (braceIdx !== -1 && p.endsWith('}')) {
    projection = p.slice(braceIdx + 1, -1).split(',').map((s) => s.trim())
    p = p.slice(0, braceIdx)
    if (p.endsWith('.')) p = p.slice(0, -1)
  }

  const segments: Segment[] = []
  let i = 0
  while (i < p.length) {
    if (p[i] === '[') {
      const end = p.indexOf(']', i)
      if (end === -1) return undefined
      if (p[i + 1] === '?') {
        const expr = p.slice(i + 2, end)
        let op: string, field: string, value: string
        const neqIdx = expr.indexOf('!=')
        if (neqIdx !== -1) {
          op = '!='
          field = expr.slice(0, neqIdx).trim()
          value = expr.slice(neqIdx + 2).trim()
        } else {
          const eqIdx = expr.indexOf('=')
          if (eqIdx === -1) return undefined
          op = '='
          field = expr.slice(0, eqIdx).trim()
          value = expr.slice(eqIdx + 1).trim()
        }
        segments.push({ type: 'filter', field, op, value })
      } else {
        segments.push({ type: 'key', value: p.slice(i + 1, end) })
      }
      i = end + 1
      if (p[i] === '.') i++
    } else {
      let end = i
      while (end < p.length && p[end] !== '.' && p[end] !== '[') end++
      segments.push({ type: 'key', value: p.slice(i, end) })
      i = end
      if (p[i] === '.') i++
    }
  }

  let current: unknown = data
  for (const seg of segments) {
    if (current === null || current === undefined || typeof current !== 'object') return undefined
    if (seg.type === 'key') {
      current = (current as Record<string, unknown>)[seg.value]
    } else {
      if (!Array.isArray(current)) return undefined
      current = (current as unknown[]).filter((item) => {
        const val = resolveNestedField(item, seg.field)
        return seg.op === '!=' ? String(val) !== seg.value : String(val) === seg.value
      })
    }
  }

  if (projection) {
    const project = (item: unknown): unknown => {
      if (item === null || item === undefined || typeof item !== 'object') return item
      const result: Record<string, unknown> = {}
      for (const field of projection) {
        result[field] = resolveNestedField(item, field)
      }
      return result
    }
    current = Array.isArray(current) ? current.map(project) : project(current)
  }

  return current
}

function resolveNestedField(data: unknown, path: string): unknown {
  const parts = path.split('.')
  let current = data
  for (const part of parts) {
    if (current === null || current === undefined || typeof current !== 'object') return undefined
    current = (current as Record<string, unknown>)[part]
  }
  return current
}
