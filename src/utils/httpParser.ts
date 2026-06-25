import type { EnvVariable, ParsedRequest } from '../store/types'

const METHOD_PATTERN = /^(GET|POST|PUT|DELETE|PATCH|HEAD|OPTIONS|TRACE|CONNECT)\s+/
const SEPARATOR_PATTERN = /^#{2,}/
const COMMENT_PATTERN = /^(\/\/|#(?!#))/
const HEADER_PATTERN = /^([A-Za-z0-9-]+)\s*:\s*(.+)$/
const NAME_PATTERN = /^#\s*@name\s*=?\s*(.+)$/

export function parseHttpFile(content: string): ParsedRequest[] {
  const lines = content.split('\n')
  const requests: ParsedRequest[] = []
  let current: Partial<ParsedRequest> | null = null
  let inBody = false
  let bodyLines: string[] = []
  let pendingName: string | undefined

  function flush(endLine: number) {
    if (current && current.method && current.url) {
      requests.push({
        method: current.method,
        url: current.url,
        headers: current.headers ?? {},
        body: bodyLines.length > 0 ? bodyLines.join('\n').trim() || null : null,
        name: current.name,
        lineStart: current.lineStart ?? 0,
        lineEnd: endLine,
      })
    }
    current = null
    inBody = false
    bodyLines = []
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const trimmed = line.trim()

    // Separator — flush previous request
    if (SEPARATOR_PATTERN.test(trimmed)) {
      flush(i - 1)
      // Check for name in separator: ### Name
      const nameMatch = trimmed.match(/^#{2,}\s+(.+)/)
      pendingName = nameMatch ? nameMatch[1].trim() : undefined
      continue
    }

    // Comment line
    if (COMMENT_PATTERN.test(trimmed)) {
      const nameMatch = trimmed.match(NAME_PATTERN)
      if (nameMatch) {
        pendingName = nameMatch[1].trim()
      }
      continue
    }

    // Empty line
    if (trimmed === '') {
      if (current && !inBody) {
        // Blank line after headers = start of body
        inBody = true
      } else if (inBody) {
        bodyLines.push('')
      }
      continue
    }

    // Request line (method + url) — starts new request even mid-body if preceded by blank line
    const methodMatch = trimmed.match(METHOD_PATTERN)
    if (methodMatch && (!inBody || (i > 0 && lines[i - 1].trim() === ''))) {
      flush(i - 1)
      const rest = trimmed.slice(methodMatch[0].length).trim()
      const parts = rest.split(/\s+/)
      current = {
        method: methodMatch[1],
        url: parts[0],
        headers: {},
        name: pendingName,
        lineStart: i,
      }
      pendingName = undefined
      continue
    }

    // Header line
    if (current && !inBody) {
      const headerMatch = trimmed.match(HEADER_PATTERN)
      if (headerMatch) {
        current.headers = current.headers ?? {}
        current.headers[headerMatch[1]] = headerMatch[2].trim()
        continue
      }
    }

    // Body line
    if (current) {
      inBody = true
      bodyLines.push(line)
    }
  }

  flush(lines.length - 1)
  return requests
}

export function resolveVariables(
  vars: Record<string, EnvVariable>,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(vars).map(([k, v]) => [k, v.value]),
  )
}

export function substituteVariables(
  text: string,
  variables: Record<string, string>,
): string {
  return text.replace(/\{\{(\w+)\}\}/g, (match, name) => {
    return variables[name] ?? match
  })
}

export function validateUrl(
  resolvedUrl: string,
  originalUrl: string,
  variables: Record<string, string>,
  envName: string,
): void {
  const unresolved = resolvedUrl.match(/\{\{(\w+)\}\}/g)
  if (unresolved) {
    const names = unresolved.map((v) => v.slice(2, -2))
    throw new Error(
      `Undefined variable${names.length > 1 ? 's' : ''}: ${names.join(', ')}\n\nAdd ${names.length > 1 ? 'them' : 'it'} to the "${envName}" environment (⌘⇧E)`,
    )
  }

  if (!resolvedUrl.trim()) {
    throw new Error('URL is empty after variable substitution')
  }

  if (!/^https?:\/\//i.test(resolvedUrl)) {
    const usedVars = originalUrl.match(/\{\{(\w+)\}\}/g)?.map((v) => v.slice(2, -2)) ?? []
    const emptyVars = usedVars.filter((name) => variables[name] === '')

    if (emptyVars.length > 0) {
      throw new Error(
        `Variable${emptyVars.length > 1 ? 's' : ''} ${emptyVars.map((v) => `"${v}"`).join(', ')} ${emptyVars.length > 1 ? 'are' : 'is'} empty in "${envName}"\n\nSet ${emptyVars.length > 1 ? 'their values' : 'a value'} in the environment editor (⌘⇧E)`,
      )
    }

    throw new Error(
      `Invalid URL: "${resolvedUrl}"\n\nURLs must start with http:// or https://`,
    )
  }
}
