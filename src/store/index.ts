import { create } from 'zustand'
import type {
  Collection,
  EnvironmentFile,
  ExecutionResult,
  HistoryEntry,
  HttpResponse,
  ParsedRequest,
  ResponseTab,
} from './types'

interface AnvilState {
  // Editor
  editorContent: string
  setEditorContent: (content: string) => void

  // Parsed requests
  parsedRequests: ParsedRequest[]
  setParsedRequests: (requests: ParsedRequest[]) => void

  // Active request (index into parsedRequests)
  activeRequestIndex: number
  setActiveRequestIndex: (index: number) => void

  // Response
  response: HttpResponse | null
  setResponse: (response: HttpResponse | null) => void
  isLoading: boolean
  setIsLoading: (loading: boolean) => void
  error: string | null
  setError: (error: string | null) => void
  responseTab: ResponseTab
  setResponseTab: (tab: ResponseTab) => void
  responseFilter: string
  setResponseFilter: (filter: string) => void

  // Run-all execution
  executionResults: ExecutionResult[] | null
  setExecutionResults: (results: ExecutionResult[] | null) => void
  selectedResultIndex: number
  setSelectedResultIndex: (index: number) => void
  updateExecutionResult: (index: number, patch: Partial<ExecutionResult>) => void
  runId: number
  incrementRunId: () => number

  // Saved filters (request identity -> JSON path filter)
  savedFilters: Record<string, string>
  setSavedFilters: (filters: Record<string, string>) => void
  updateSavedFilter: (identity: string, filter: string) => void

  // Request history (in-memory)
  history: HistoryEntry[]
  addHistoryEntry: (entry: HistoryEntry) => void

  // Environments
  environments: EnvironmentFile
  setEnvironments: (env: EnvironmentFile) => void
  setActiveEnvironment: (name: string) => void

  // Collections
  collections: Collection[]
  setCollections: (collections: Collection[]) => void
  activeCollectionId: string | null
  setActiveCollectionId: (id: string | null) => void
}

const DEFAULT_CONTENT = `### Get example
GET https://httpbin.org/get
Accept: application/json

### Post example
POST https://httpbin.org/post
Content-Type: application/json

{
  "name": "Anvil",
  "type": "http-client"
}

### With headers
GET https://httpbin.org/headers
X-Custom-Header: hello-from-anvil
Accept: application/json
`

export const useStore = create<AnvilState>((set) => ({
  editorContent: DEFAULT_CONTENT,
  setEditorContent: (content) => set({ editorContent: content }),

  parsedRequests: [],
  setParsedRequests: (requests) => set({ parsedRequests: requests }),

  activeRequestIndex: 0,
  setActiveRequestIndex: (index) => set({ activeRequestIndex: index }),

  response: null,
  setResponse: (response) => set({ response }),
  isLoading: false,
  setIsLoading: (loading) => set({ isLoading: loading }),
  error: null,
  setError: (error) => set({ error }),
  responseTab: 'body',
  setResponseTab: (tab) => set({ responseTab: tab }),
  responseFilter: '',
  setResponseFilter: (filter) => set({ responseFilter: filter }),

  executionResults: null,
  setExecutionResults: (results) => set({ executionResults: results }),
  selectedResultIndex: 0,
  setSelectedResultIndex: (index) => set({ selectedResultIndex: index }),
  updateExecutionResult: (idx, patch) =>
    set((state) => {
      if (!state.executionResults) return state
      const results = [...state.executionResults]
      results[idx] = { ...results[idx], ...patch }
      return { executionResults: results }
    }),
  runId: 0,
  incrementRunId: () => {
    let newId = 0
    set((s) => {
      newId = s.runId + 1
      return { runId: newId }
    })
    return newId
  },

  savedFilters: {},
  setSavedFilters: (filters) => set({ savedFilters: filters }),
  updateSavedFilter: (identity, filter) =>
    set((state) => ({
      savedFilters: { ...state.savedFilters, [identity]: filter },
    })),

  history: [],
  addHistoryEntry: (entry) =>
    set((state) => ({
      history: [entry, ...state.history].slice(0, 100),
    })),

  environments: {
    environments: [{ name: 'default', variables: {} as Record<string, import('./types').EnvVariable> }],
    active: 'default',
  },
  setEnvironments: (env) => set({ environments: env }),
  setActiveEnvironment: (name) =>
    set((state) => ({
      environments: { ...state.environments, active: name },
    })),

  collections: [],
  setCollections: (collections) => set({ collections }),
  activeCollectionId: null,
  setActiveCollectionId: (id) => set({ activeCollectionId: id }),
}))
