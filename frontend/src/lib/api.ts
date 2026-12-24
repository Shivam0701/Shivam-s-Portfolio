import seed from '@shared/content.seed.json'
import type { PortfolioContent } from '../data/types'

/**
 * Base URL of the FastAPI backend.
 * - Development: empty → requests go to /api and Vite proxies them.
 * - Production: set VITE_API_URL (e.g. https://api.yourdomain.com).
 *   If it is unset in production the site still works from the bundled seed content;
 *   SHIRA then runs in its offline, retrieval-only mode.
 */
export const API_BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')
export const apiUrl = (path: string) => `${API_BASE}${path}`

export const seedContent = seed as PortfolioContent

export interface Capabilities {
  llm: boolean
  embeddings: boolean
  stt: boolean
  tts: boolean
  resume?: boolean
  model?: string | null
}

async function getJson<T>(path: string, timeoutMs = 6000): Promise<T> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(apiUrl(path), { signal: ctrl.signal })
    if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
    return (await res.json()) as T
  } finally {
    clearTimeout(timer)
  }
}

/** Fetch live content from the API; falls back to the bundled seed. */
export async function loadContent(): Promise<{ content: PortfolioContent; source: 'api' | 'seed' }> {
  try {
    const content = await getJson<PortfolioContent>('/api/content')
    return { content, source: 'api' }
  } catch {
    return { content: seedContent, source: 'seed' }
  }
}

export async function loadCapabilities(): Promise<Capabilities | null> {
  try {
    return await getJson<Capabilities>('/api/capabilities', 5000)
  } catch {
    return null
  }
}

/** Resume URL: the admin-uploaded file when the API has one, else the static file shipped with the site. */
export function resumeHref(content: PortfolioContent, caps: Capabilities | null) {
  return caps?.resume ? apiUrl('/api/resume') : content.resume.staticPath
}
