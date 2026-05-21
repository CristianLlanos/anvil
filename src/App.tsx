import { useEffect, useCallback, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { useStore } from './store'
import { Editor } from './components/Editor'
import { ResponsePanel } from './components/ResponsePanel'
import { EnvironmentPicker } from './components/EnvironmentPicker'
import { EnvironmentEditor } from './components/EnvironmentEditor'
import { parseHttpFile, resolveVariables, substituteVariables } from './utils/httpParser'
import { getRequestIdentity } from './utils/requestIdentity'
import { HistoryPanel } from './components/HistoryPanel'
import type { Collection, EnvironmentFile, ExecutionResult, HttpRequest, HttpResponse } from './store/types'

const SCRATCH_ID = 'scratch'
const SAVE_DEBOUNCE_MS = 1000

export default function App() {
  const editorContent = useStore((s) => s.editorContent)
  const setEditorContent = useStore((s) => s.setEditorContent)
  const setParsedRequests = useStore((s) => s.setParsedRequests)
  const setResponse = useStore((s) => s.setResponse)
  const setIsLoading = useStore((s) => s.setIsLoading)
  const setError = useStore((s) => s.setError)
  const environments = useStore((s) => s.environments)
  const setActiveRequestIndex = useStore((s) => s.setActiveRequestIndex)
  const savedFilters = useStore((s) => s.savedFilters)
  const [dividerX, setDividerX] = useState(50)
  const [showEnvEditor, setShowEnvEditor] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const [ready, setReady] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  // Load scratch collection and saved filters on startup
  useEffect(() => {
    Promise.all([
      invoke<Collection[]>('load_collections'),
      invoke<Record<string, string>>('load_filters').catch(() => ({})),
      invoke<EnvironmentFile>('load_environments').catch(() => null),
    ]).then(([collections, filters, envFile]) => {
      const scratch = collections.find((c) => c.id === SCRATCH_ID)
      if (scratch && scratch.content.trim()) {
        setEditorContent(scratch.content)
      }
      useStore.getState().setSavedFilters(filters)
      if (envFile) {
        useStore.getState().setEnvironments(envFile)
      }
      setReady(true)
    }).catch(() => setReady(true))
  }, [setEditorContent])

  // Auto-save editor content
  useEffect(() => {
    if (!ready) return
    const timer = setTimeout(() => {
      invoke('save_collection', {
        collection: { id: SCRATCH_ID, name: SCRATCH_ID, content: editorContent },
      }).catch(() => {})
    }, SAVE_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [editorContent, ready])

  // Auto-save filters
  useEffect(() => {
    if (!ready) return
    const timer = setTimeout(() => {
      invoke('save_filters', { filters: savedFilters }).catch(() => {})
    }, SAVE_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [savedFilters, ready])

  // Auto-save environments (active selection + variable changes from picker)
  useEffect(() => {
    if (!ready) return
    const timer = setTimeout(() => {
      invoke('save_environments', { envFile: environments }).catch(() => {})
    }, SAVE_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [environments, ready])

  // Cmd+H to open history
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key === 'h') {
        e.preventDefault()
        setShowHistory((prev) => !prev)
      }
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [])

  // Cmd+Shift+E to open environment editor
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key === 'e') {
        e.preventDefault()
        setShowEnvEditor((prev) => !prev)
      }
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [])

  // Parse .http content on change
  useEffect(() => {
    const requests = parseHttpFile(editorContent)
    setParsedRequests(requests)
  }, [editorContent, setParsedRequests])

  const runRequest = useCallback(
    async (index: number) => {
      const requests = parseHttpFile(editorContent)
      const req = requests[index]
      if (!req) return

      setActiveRequestIndex(index)
      useStore.getState().setExecutionResults(null)
      setResponse(null)
      setError(null)
      setIsLoading(true)

      try {
        // Resolve environment variables
        const activeEnv = environments.environments.find(
          (e) => e.name === environments.active,
        )
        const vars = resolveVariables(activeEnv?.variables ?? {})

        const resolvedUrl = substituteVariables(req.url, vars)
        const unresolvedVars = resolvedUrl.match(/\{\{(\w+)\}\}/g)
        if (unresolvedVars) {
          const names = unresolvedVars.map((v) => v.slice(2, -2))
          throw new Error(
            `Undefined variable${names.length > 1 ? 's' : ''}: ${names.join(', ')}\n\nAdd ${names.length > 1 ? 'them' : 'it'} to the "${environments.active ?? 'default'}" environment (⌘⇧E)`,
          )
        }

        const resolvedRequest: HttpRequest = {
          method: req.method,
          url: resolvedUrl,
          headers: Object.fromEntries(
            Object.entries(req.headers).map(([k, v]) => [
              k,
              substituteVariables(v, vars),
            ]),
          ),
          body: req.body ? substituteVariables(req.body, vars) : null,
        }

        const response = await invoke<HttpResponse>('execute_request', {
          request: resolvedRequest,
        })

        setResponse(response)
        const identity = getRequestIdentity(req)
        const filter = useStore.getState().savedFilters[identity] ?? ''
        useStore.getState().setResponseFilter(filter)
        useStore.getState().addHistoryEntry({
          id: crypto.randomUUID(),
          requestIdentity: identity,
          method: req.method,
          url: req.url,
          name: req.name,
          response,
          filter,
          timestamp: Date.now(),
        })
      } catch (err) {
        setError(String(err))
      } finally {
        setIsLoading(false)
      }
    },
    [editorContent, environments, setActiveRequestIndex, setResponse, setError, setIsLoading],
  )

  const runAllRequests = useCallback(
    async () => {
      const requests = parseHttpFile(editorContent)
      if (requests.length === 0) return

      const activeEnv = environments.environments.find(
        (e) => e.name === environments.active,
      )
      const vars = resolveVariables(activeEnv?.variables ?? {})

      const sf = useStore.getState().savedFilters
      const initial: ExecutionResult[] = requests.map((req, i) => ({
        index: i,
        status: 'pending',
        response: null,
        error: null,
        filter: sf[getRequestIdentity(req)] ?? '',
      }))

      setResponse(null)
      setError(null)
      setIsLoading(true)
      useStore.getState().setExecutionResults(initial)
      useStore.getState().setSelectedResultIndex(0)
      const currentRunId = useStore.getState().incrementRunId()

      for (let i = 0; i < requests.length; i++) {
        if (useStore.getState().runId !== currentRunId) break
        const req = requests[i]
        useStore.getState().updateExecutionResult(i, { status: 'sending' })
        useStore.getState().setSelectedResultIndex(i)

        try {
          const resolvedRequest: HttpRequest = {
            method: req.method,
            url: substituteVariables(req.url, vars),
            headers: Object.fromEntries(
              Object.entries(req.headers).map(([k, v]) => [
                k,
                substituteVariables(v, vars),
              ]),
            ),
            body: req.body ? substituteVariables(req.body, vars) : null,
          }
          const response = await invoke<HttpResponse>('execute_request', {
            request: resolvedRequest,
          })
          useStore.getState().updateExecutionResult(i, { status: 'done', response })
          const identity = getRequestIdentity(req)
          useStore.getState().addHistoryEntry({
            id: crypto.randomUUID(),
            requestIdentity: identity,
            method: req.method,
            url: req.url,
            name: req.name,
            response,
            filter: useStore.getState().savedFilters[identity] ?? '',
            timestamp: Date.now(),
          })
        } catch (err) {
          useStore.getState().updateExecutionResult(i, { status: 'error', error: String(err) })
        }
      }

      setIsLoading(false)
    },
    [editorContent, environments, setResponse, setError, setIsLoading],
  )

  // Divider drag
  const onDividerMouseDown = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault()
      const startX = e.clientX
      const startPercent = dividerX

      const onMouseMove = (e: MouseEvent) => {
        if (!containerRef.current) return
        const rect = containerRef.current.getBoundingClientRect()
        const dx = e.clientX - startX
        const dpercent = (dx / rect.width) * 100
        const next = Math.min(80, Math.max(20, startPercent + dpercent))
        setDividerX(next)
      }

      const onMouseUp = () => {
        document.removeEventListener('mousemove', onMouseMove)
        document.removeEventListener('mouseup', onMouseUp)
      }

      document.addEventListener('mousemove', onMouseMove)
      document.addEventListener('mouseup', onMouseUp)
    },
    [dividerX],
  )

  return (
    <div className="flex flex-col h-full bg-bg">
      {/* Header */}
      <header className="flex items-center justify-between px-4 py-2 border-b border-border bg-surface font-sans">
        <div className="flex items-center gap-3">
          <h1 className="text-[13px] font-semibold text-text-primary tracking-tight">
            Anvil
          </h1>
          <span className="text-text-secondary text-[11px] opacity-30">|</span>
          <span className="text-text-secondary text-[11px] font-medium tracking-wide uppercase">HTTP Client</span>
        </div>
        <div className="flex items-center gap-3">
          <EnvironmentPicker onEditEnvironments={() => setShowEnvEditor(true)} />
          <button
            onClick={() => {
              const idx = useStore.getState().activeRequestIndex
              runRequest(idx)
            }}
            className="flex items-center gap-1.5 px-3 py-1 bg-accent text-white rounded text-[11px] font-semibold hover:bg-accent/80 transition-colors"
          >
            <span>&#9654;</span> Run
          </button>
        </div>
      </header>

      {/* Main split pane */}
      <div ref={containerRef} className="flex flex-1 overflow-hidden">
        {/* Editor pane */}
        <div className="overflow-hidden" style={{ width: `${dividerX}%` }}>
          {ready && <Editor onRunRequest={runRequest} onRunAllRequests={runAllRequests} />}
        </div>

        {/* Divider */}
        <div
          onMouseDown={onDividerMouseDown}
          className="w-1 bg-border hover:bg-accent cursor-col-resize transition-colors shrink-0"
        />

        {/* Response pane */}
        <div className="overflow-hidden" style={{ width: `${100 - dividerX}%` }}>
          <ResponsePanel />
        </div>
      </div>
      {/* Environment editor modal */}
      {showEnvEditor && (
        <EnvironmentEditor onClose={() => setShowEnvEditor(false)} />
      )}
      {showHistory && (
        <HistoryPanel
          onClose={() => setShowHistory(false)}
          onSelectEntry={(entry) => {
            useStore.getState().setExecutionResults(null)
            setResponse(entry.response)
            setError(null)
            useStore.getState().setResponseFilter(entry.filter)
            setShowHistory(false)
          }}
        />
      )}
    </div>
  )
}
