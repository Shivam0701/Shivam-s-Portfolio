import { apiUrl } from '../lib/api'

const KEY = 'sr.admin.token'

export function getToken(): string | null {
  try {
    const raw = sessionStorage.getItem(KEY)
    if (!raw) return null
    const { token, exp } = JSON.parse(raw) as { token: string; exp: string }
    if (new Date(exp).getTime() < Date.now()) {
      sessionStorage.removeItem(KEY)
      return null
    }
    return token
  } catch {
    return null
  }
}

export function setToken(token: string, exp: string) {
  sessionStorage.setItem(KEY, JSON.stringify({ token, exp }))
}

export function clearToken() {
  sessionStorage.removeItem(KEY)
}

export class ApiError extends Error {
  status: number
  detail: unknown
  constructor(status: number, detail: unknown) {
    super(typeof detail === 'string' ? detail : `Request failed (${status})`)
    this.status = status
    this.detail = detail
  }
}

let onUnauthorized: () => void = () => {}
export const setUnauthorizedHandler = (fn: () => void) => {
  onUnauthorized = fn
}

export async function adminFetch<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken()
  const headers = new Headers(init.headers)
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (init.body && !(init.body instanceof FormData)) headers.set('Content-Type', 'application/json')
  const res = await fetch(apiUrl(path), { ...init, headers })
  if (res.status === 401) {
    clearToken()
    onUnauthorized()
  }
  if (!res.ok) {
    let detail: unknown = res.statusText
    try {
      detail = (await res.json()).detail
    } catch {
      /* not JSON */
    }
    throw new ApiError(res.status, detail)
  }
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}

export async function login(username: string, password: string) {
  const res = await fetch(apiUrl('/api/admin/login'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  })
  if (!res.ok) {
    const detail = await res.json().catch(() => ({ detail: 'Login failed' }))
    throw new ApiError(res.status, detail.detail ?? 'Login failed')
  }
  const { token, expires_at } = (await res.json()) as { token: string; expires_at: string }
  setToken(token, expires_at)
}

export interface AuthConfig {
  password: boolean
  google_client_id: string | null
  /** Settings still needed for Google sign-in, e.g. ["GOOGLE_CLIENT_ID", "ADMIN_EMAILS"] */
  google_missing?: string[]
}

export async function getAuthConfig(): Promise<AuthConfig> {
  const res = await fetch(apiUrl('/api/admin/auth-config'))
  if (!res.ok) throw new ApiError(res.status, 'Cannot reach the API. Is the backend running?')
  return (await res.json()) as AuthConfig
}

export async function loginWithGoogle(credential: string) {
  const res = await fetch(apiUrl('/api/admin/google'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ credential }),
  })
  if (!res.ok) {
    const detail = await res.json().catch(() => ({ detail: 'Google sign-in failed' }))
    throw new ApiError(res.status, detail.detail ?? 'Google sign-in failed')
  }
  const { token, expires_at } = (await res.json()) as { token: string; expires_at: string }
  setToken(token, expires_at)
}

export function describeError(e: unknown): string {
  if (e instanceof ApiError) {
    if (Array.isArray(e.detail)) {
      return (e.detail as { loc: (string | number)[]; msg: string }[])
        .map((d) => `${d.loc.filter((x) => x !== 'body').join(' › ') || 'value'}: ${d.msg}`)
        .join('\n')
    }
    return e.message
  }
  if (e instanceof TypeError) return 'Cannot reach the API. Is the backend running?'
  return String(e)
}
