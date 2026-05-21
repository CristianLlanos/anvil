import type { ParsedRequest } from '../store/types'

export function getRequestIdentity(req: ParsedRequest): string {
  if (req.name) return req.name
  try {
    const u = new URL(req.url)
    return `${req.method} ${u.host}${u.pathname}`
  } catch {
    return `${req.method} ${req.url}`
  }
}
