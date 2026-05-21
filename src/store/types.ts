export interface HttpHeader {
  key: string
  value: string
}

export interface HttpRequest {
  method: string
  url: string
  headers: Record<string, string>
  body: string | null
}

export interface HttpResponse {
  status: number
  status_text: string
  headers: Record<string, string>
  body: string
  duration_ms: number
  size_bytes: number
}

export interface ParsedRequest {
  name?: string
  method: string
  url: string
  headers: Record<string, string>
  body: string | null
  lineStart: number
  lineEnd: number
}

export interface EnvVariable {
  value: string
  secret?: boolean
}

export interface Environment {
  name: string
  variables: Record<string, EnvVariable>
}

export interface EnvironmentFile {
  environments: Environment[]
  active: string | null
}

export interface Collection {
  id: string
  name: string
  content: string
}

export type ResponseTab = 'body' | 'headers'

export type ExecutionStatus = 'pending' | 'sending' | 'done' | 'error'

export interface HistoryEntry {
  id: string
  requestIdentity: string
  method: string
  url: string
  name?: string
  response: HttpResponse
  filter: string
  timestamp: number
}

export interface ExecutionResult {
  index: number
  status: ExecutionStatus
  response: HttpResponse | null
  error: string | null
  filter: string
}
