import type { ContentfulStatusCode } from 'hono/utils/http-status'
import http from 'node:http'

export class HTTPError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
    this.name = 'HTTPError'
  }
}

export function isContentfulStatusCode(status: number): status is ContentfulStatusCode {
  return ![101, 204, 205, 304].includes(status) && http.STATUS_CODES[status] !== undefined
}

export function parseMap(text: string): Map<string, string> {
  const map = new Map<string, string>()

  for (const part of text
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)) {
    const idx = part.indexOf(':')
    if (idx === -1) {
      continue
    }
    const key = part.slice(0, idx).trim()
    if (!key) {
      continue
    }
    const value = part.slice(idx + 1).trim()
    map.set(key, value)
  }

  return map
}
