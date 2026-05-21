import { useEffect, useRef, useState, useCallback } from 'react'
import { EditorView, keymap, lineNumbers, drawSelection, highlightActiveLine, highlightActiveLineGutter } from '@codemirror/view'
import { EditorState, Prec, StateEffect, StateField } from '@codemirror/state'
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands'
import { bracketMatching } from '@codemirror/language'
import { Decoration, ViewPlugin } from '@codemirror/view'
import type { DecorationSet } from '@codemirror/view'
import type { ViewUpdate } from '@codemirror/view'
import { RangeSetBuilder } from '@codemirror/state'
import { useStore } from '../store'
import { RequestSwitcher } from './RequestSwitcher'

// Simple decoration-based syntax highlighting for .http files
const METHOD_RE = /^(GET|POST|PUT|DELETE|PATCH|HEAD|OPTIONS|TRACE|CONNECT)\s/
const SEPARATOR_RE = /^#{2,}/
const COMMENT_RE = /^(\/\/|#(?!#))/
const HEADER_RE = /^([A-Za-z0-9-]+)\s*:\s*/
const VARIABLE_RE = /\{\{(\w+)\}\}/g

const methodDeco = Decoration.mark({ class: 'cm-http-method' })
const urlDeco = Decoration.mark({ class: 'cm-http-url' })
const separatorDeco = Decoration.mark({ class: 'cm-http-separator' })
const commentDeco = Decoration.mark({ class: 'cm-http-comment' })
const headerNameDeco = Decoration.mark({ class: 'cm-http-header-name' })
const headerValueDeco = Decoration.mark({ class: 'cm-http-header-value' })
const variableDeco = Decoration.mark({ class: 'cm-http-variable' })
const jsonKeyDeco = Decoration.mark({ class: 'cm-json-key' })
const jsonStringDeco = Decoration.mark({ class: 'cm-json-string' })
const jsonNumberDeco = Decoration.mark({ class: 'cm-json-number' })
const jsonBoolDeco = Decoration.mark({ class: 'cm-json-bool' })

function buildDecorations(view: EditorView): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>()
  let inBody = false
  let hasRequest = false

  for (let i = 1; i <= view.state.doc.lines; i++) {
    const line = view.state.doc.line(i)
    const text = line.text
    const trimmed = text.trim()

    if (SEPARATOR_RE.test(trimmed)) {
      builder.add(line.from, line.to, separatorDeco)
      inBody = false
      hasRequest = false
      continue
    }

    if (COMMENT_RE.test(trimmed)) {
      builder.add(line.from, line.to, commentDeco)
      continue
    }

    if (trimmed === '' && hasRequest && !inBody) {
      inBody = true
      continue
    }

    const methodMatch = trimmed.match(METHOD_RE)
    const prevLineBlank = i > 1 && view.state.doc.line(i - 1).text.trim() === ''
    if (methodMatch && (!inBody || prevLineBlank)) {
      inBody = false
      hasRequest = true
      const methodEnd = line.from + text.indexOf(methodMatch[1]) + methodMatch[1].length
      builder.add(line.from + text.indexOf(methodMatch[1]), methodEnd, methodDeco)
      if (methodEnd < line.to) {
        builder.add(methodEnd + 1, line.to, urlDeco)
      }
      // Check for variables in URL
      addVariableDecos(builder, line, text)
      continue
    }

    if (hasRequest && !inBody) {
      const headerMatch = text.match(HEADER_RE)
      if (headerMatch) {
        const colonIdx = text.indexOf(':')
        builder.add(line.from, line.from + colonIdx, headerNameDeco)
        builder.add(line.from + colonIdx + 1, line.to, headerValueDeco)
        addVariableDecos(builder, line, text)
        continue
      }
    }

    if (inBody) {
      addJsonDecos(builder, line, text)
    }
    addVariableDecos(builder, line, text)
  }

  return builder.finish()
}

function addVariableDecos(
  builder: RangeSetBuilder<Decoration>,
  line: { from: number },
  text: string,
) {
  let match
  VARIABLE_RE.lastIndex = 0
  while ((match = VARIABLE_RE.exec(text)) !== null) {
    builder.add(line.from + match.index, line.from + match.index + match[0].length, variableDeco)
  }
}

function addJsonDecos(
  builder: RangeSetBuilder<Decoration>,
  line: { from: number },
  text: string,
) {
  let i = 0
  while (i < text.length) {
    if (text[i] === '"') {
      let end = i + 1
      while (end < text.length && text[end] !== '"') {
        if (text[end] === '\\') end++
        end++
      }
      end++
      let j = end
      while (j < text.length && text[j] === ' ') j++
      const isKey = text[j] === ':'
      builder.add(line.from + i, line.from + Math.min(end, text.length), isKey ? jsonKeyDeco : jsonStringDeco)
      i = end
    } else if ((/\d/.test(text[i]) || (text[i] === '-' && /\d/.test(text[i + 1] ?? ''))) && (i === 0 || /[\s,\[:{]/.test(text[i - 1]))) {
      let end = i
      if (text[end] === '-') end++
      while (end < text.length && /[\d.eE+\-]/.test(text[end])) end++
      if (end > i) {
        builder.add(line.from + i, line.from + end, jsonNumberDeco)
        i = end
      } else {
        i++
      }
    } else if (/[tfn]/.test(text[i]) && (i === 0 || /[\s,\[:{]/.test(text[i - 1]))) {
      const rest = text.slice(i)
      const m = rest.match(/^(true|false|null)\b/)
      if (m) {
        builder.add(line.from + i, line.from + i + m[0].length, jsonBoolDeco)
        i += m[0].length
      } else {
        i++
      }
    } else {
      i++
    }
  }
}

const httpHighlighter = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet
    constructor(view: EditorView) {
      this.decorations = buildDecorations(view)
    }
    update(update: ViewUpdate) {
      if (update.docChanged || update.viewportChanged) {
        this.decorations = buildDecorations(update.view)
      }
    }
  },
  { decorations: (v) => v.decorations },
)

// Cmd-held / Cmd+Shift-held request highlight
const cmdHeldEffect = StateEffect.define<boolean>()
const cmdHeldField = StateField.define<boolean>({
  create: () => false,
  update(value, tr) {
    for (const e of tr.effects) {
      if (e.is(cmdHeldEffect)) return e.value
    }
    return value
  },
})

const shiftHeldEffect = StateEffect.define<boolean>()
const shiftHeldField = StateField.define<boolean>({
  create: () => false,
  update(value, tr) {
    for (const e of tr.effects) {
      if (e.is(shiftHeldEffect)) return e.value
    }
    return value
  },
})

const cmdHighlightDeco = Decoration.line({ class: 'cm-cmd-highlight' })

const cmdHighlightPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet
    constructor(view: EditorView) {
      this.decorations = this.build(view)
    }
    update(update: ViewUpdate) {
      if (
        update.docChanged ||
        update.selectionSet ||
        update.transactions.some((t) =>
          t.effects.some((e) => e.is(cmdHeldEffect) || e.is(shiftHeldEffect)),
        )
      ) {
        this.decorations = this.build(update.view)
      }
    }
    build(view: EditorView): DecorationSet {
      if (!view.state.field(cmdHeldField)) return Decoration.none
      const requests = useStore.getState().parsedRequests
      if (requests.length === 0) return Decoration.none

      const builder = new RangeSetBuilder<Decoration>()

      if (view.state.field(shiftHeldField)) {
        for (const req of requests) {
          for (let i = req.lineStart; i <= req.lineEnd && i + 1 <= view.state.doc.lines; i++) {
            builder.add(view.state.doc.line(i + 1).from, view.state.doc.line(i + 1).from, cmdHighlightDeco)
          }
        }
      } else {
        const pos = view.state.selection.main.head
        const line = view.state.doc.lineAt(pos).number - 1
        const idx = requests.findIndex((r) => line >= r.lineStart && line <= r.lineEnd)
        const req = idx >= 0 ? requests[idx] : requests[useStore.getState().activeRequestIndex]
        if (!req) return Decoration.none
        for (let i = req.lineStart; i <= req.lineEnd && i + 1 <= view.state.doc.lines; i++) {
          builder.add(view.state.doc.line(i + 1).from, view.state.doc.line(i + 1).from, cmdHighlightDeco)
        }
      }
      return builder.finish()
    }
  },
  { decorations: (v) => v.decorations },
)

const darkTheme = EditorView.theme({
  '&': {
    backgroundColor: 'transparent',
  },
  '.cm-scroller': {
    fontFamily: 'var(--font-mono)',
  },
})

interface EditorProps {
  onRunRequest: (index: number) => void
  onRunAllRequests: () => void
}

export function Editor({ onRunRequest, onRunAllRequests }: EditorProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<EditorView | null>(null)
  const onRunRequestRef = useRef(onRunRequest)
  onRunRequestRef.current = onRunRequest
  const onRunAllRequestsRef = useRef(onRunAllRequests)
  onRunAllRequestsRef.current = onRunAllRequests
  const editorContent = useStore((s) => s.editorContent)
  const setEditorContent = useStore((s) => s.setEditorContent)
  const parsedRequests = useStore((s) => s.parsedRequests)
  const activeRequestIndex = useStore((s) => s.activeRequestIndex)
  const setActiveRequestIndex = useStore((s) => s.setActiveRequestIndex)
  const [switcherOpen, setSwitcherOpen] = useState(false)

  const scrollToRequest = useCallback((index: number) => {
    setActiveRequestIndex(index)
    if (viewRef.current) {
      const req = useStore.getState().parsedRequests[index]
      if (req) {
        const line = viewRef.current.state.doc.line(req.lineStart + 1)
        viewRef.current.dispatch({
          selection: { anchor: line.from },
          scrollIntoView: true,
        })
      }
    }
  }, [setActiveRequestIndex])

  // Global Cmd+E / Ctrl+E to open switcher
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key === 'e') {
        e.preventDefault()
        setSwitcherOpen((prev) => !prev)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  useEffect(() => {
    if (!containerRef.current) return

    const state = EditorState.create({
      doc: editorContent,
      extensions: [
        lineNumbers(),
        drawSelection(),
        highlightActiveLine(),
        highlightActiveLineGutter(),
        bracketMatching(),
        history(),
        Prec.highest(keymap.of([
          {
            key: 'Mod-Shift-Enter',
            run: () => {
              onRunAllRequestsRef.current()
              return true
            },
          },
          {
            key: 'Mod-l',
            run: (view) => {
              const pos = view.state.selection.main.head
              const cursorLine = view.state.doc.lineAt(pos).number - 1
              const requests = useStore.getState().parsedRequests
              const req = requests.find((r) => cursorLine >= r.lineStart && cursorLine <= r.lineEnd)
              if (!req?.body) return true

              let bodyStartLine = -1
              for (let ln = req.lineStart; ln <= req.lineEnd; ln++) {
                const lineText = view.state.doc.line(ln + 1).text.trim()
                if (lineText === '' && bodyStartLine === -1) {
                  bodyStartLine = ln + 1
                  break
                }
              }
              if (bodyStartLine === -1) {
                const firstNonHeader = req.lineStart + 1
                for (let ln = firstNonHeader; ln <= req.lineEnd; ln++) {
                  const lineText = view.state.doc.line(ln + 1).text
                  if (!/^[A-Za-z0-9-]+\s*:/.test(lineText) && !/^(GET|POST|PUT|DELETE|PATCH|HEAD|OPTIONS)\s/.test(lineText.trim())) {
                    bodyStartLine = ln
                    break
                  }
                }
              }
              if (bodyStartLine === -1) return true

              const from = view.state.doc.line(bodyStartLine + 1).from
              const to = view.state.doc.line(req.lineEnd + 1).to
              const bodyText = view.state.sliceDoc(from, to).trim()

              try {
                const parsed = JSON.parse(bodyText)
                const formatted = JSON.stringify(parsed, null, 2)
                if (formatted !== bodyText) {
                  view.dispatch({
                    changes: { from, to, insert: '\n' + formatted + '\n' },
                  })
                }
              } catch {
                // not valid JSON, do nothing
              }
              return true
            },
          },
          {
            key: 'Mod-Enter',
            run: (view) => {
              const pos = view.state.selection.main.head
              const line = view.state.doc.lineAt(pos).number - 1
              const requests = useStore.getState().parsedRequests
              const idx = requests.findIndex(
                (r) => line >= r.lineStart && line <= r.lineEnd,
              )
              if (idx >= 0) {
                onRunRequestRef.current(idx)
              } else if (requests.length > 0) {
                onRunRequestRef.current(useStore.getState().activeRequestIndex)
              }
              return true
            },
          },
        ])),
        keymap.of([
          ...defaultKeymap,
          ...historyKeymap,
        ]),
        httpHighlighter,
        cmdHeldField,
        shiftHeldField,
        cmdHighlightPlugin,
        darkTheme,
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            setEditorContent(update.state.doc.toString())
          }
        }),
      ],
    })

    const view = new EditorView({
      state,
      parent: containerRef.current,
    })

    viewRef.current = view

    const syncModState = (cmd: boolean, shift: boolean) => {
      const effects: StateEffect<boolean>[] = []
      if (cmd !== view.state.field(cmdHeldField)) effects.push(cmdHeldEffect.of(cmd))
      if (shift !== view.state.field(shiftHeldField)) effects.push(shiftHeldEffect.of(shift))
      if (effects.length > 0) view.dispatch({ effects })
    }
    const onKeyDown = (e: KeyboardEvent) =>
      syncModState(e.metaKey || e.key === 'Meta', e.shiftKey || e.key === 'Shift')
    const onKeyUp = (e: KeyboardEvent) =>
      syncModState(e.metaKey && e.key !== 'Meta', e.shiftKey && e.key !== 'Shift')
    const onBlur = () => syncModState(false, false)
    document.addEventListener('keydown', onKeyDown, true)
    document.addEventListener('keyup', onKeyUp, true)

    return () => {
      document.removeEventListener('keydown', onKeyDown, true)
      document.removeEventListener('keyup', onKeyUp, true)
      window.removeEventListener('blur', onBlur)
      view.destroy()
      viewRef.current = null
    }
    // Only create editor once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const activeReq = parsedRequests[activeRequestIndex]

  return (
    <div className="flex flex-col h-full">
      {/* Editor */}
      <div ref={containerRef} className="flex-1 overflow-auto" />

      {/* Status bar */}
      <div className="flex items-center justify-between px-3 py-1 border-t border-border text-text-secondary text-[10px] font-sans">
        <span className="tracking-wide">
          {parsedRequests.length} request{parsedRequests.length !== 1 ? 's' : ''}
        </span>
        <div className="flex items-center gap-3 opacity-50">
          <span>{navigator.platform.includes('Mac') ? '\u2318' : 'Ctrl+'}E switch</span>
          <span>{navigator.platform.includes('Mac') ? '\u2318\u21E7' : 'Ctrl+Shift+'}E environments</span>
          <span>{navigator.platform.includes('Mac') ? '\u2318' : 'Ctrl+'}Enter run</span>
          <span>{navigator.platform.includes('Mac') ? '\u2318\u21e7' : 'Ctrl+Shift+'}Enter run all</span>
          <span>{navigator.platform.includes('Mac') ? '\u2318' : 'Ctrl+'}L format</span>
          <span>{navigator.platform.includes('Mac') ? '\u2318' : 'Ctrl+'}H history</span>
        </div>
      </div>

      {/* Request switcher */}
      {switcherOpen && (
        <RequestSwitcher
          requests={parsedRequests}
          activeIndex={activeRequestIndex}
          onSelect={scrollToRequest}
          onClose={() => setSwitcherOpen(false)}
        />
      )}
    </div>
  )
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
    return url.length > 30 ? url.slice(0, 30) + '...' : url
  }
}
