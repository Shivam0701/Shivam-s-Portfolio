import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import type { PortfolioContent } from '../data/types'
import { apiUrl } from '../lib/api'
import { adminFetch, clearToken, describeError, getAuthConfig, getToken, login, loginWithGoogle, setUnauthorizedHandler, type AuthConfig } from './adminApi'
import { GoogleButton } from './GoogleButton'
import { SectionEditor } from './Editors'
import { SPECS } from './specs'
import './admin.css'

/* ───────────── Login ───────────── */

function Login({ onDone }: { onDone: () => void }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [config, setConfig] = useState<AuthConfig | null>(null)

  useEffect(() => {
    getAuthConfig().then(setConfig, (e) => setError(describeError(e)))
  }, [])

  const google = async (credential: string) => {
    setBusy(true)
    setError('')
    try {
      await loginWithGoogle(credential)
      onDone()
    } catch (err) {
      setError(describeError(err))
    } finally {
      setBusy(false)
    }
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await login(username, password)
      setPassword('')
      onDone()
    } catch (err) {
      setError(describeError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="a-login">
      <form className="a-login__card" onSubmit={submit}>
        <p className="a-eyebrow">Portfolio admin</p>
        <h1>Sign in</h1>
        {config?.google_client_id ? (
          <GoogleButton clientId={config.google_client_id} onCredential={google} onError={setError} />
        ) : (
          config && (
            <div className="a-google-off">
              <button type="button" className="a-google-off__btn" disabled aria-describedby="google-off-hint">
                <span className="a-google-off__g" aria-hidden="true">G</span> Sign in with Google
              </button>
              <p id="google-off-hint" className="a-hint">
                {config.google_missing?.[0] === 'config'
                  ? 'Google sign-in is not configured on this server.'
                  : `Google sign-in turns on after you add ${(config.google_missing ?? ['GOOGLE_CLIENT_ID', 'ADMIN_EMAILS']).join(' and ')} to the .env file and restart the backend.`}
              </p>
            </div>
          )
        )}
        {config?.password && <p className="a-or">or with your password</p>}
        {config?.password !== false && (
          <>
            <div className="a-field">
              <label className="a-label" htmlFor="u">
                Username
              </label>
              <input id="u" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} required />
            </div>
            <div className="a-field">
              <label className="a-label" htmlFor="p">
                Password
              </label>
              <input id="p" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </div>
          </>
        )}
        {config && !config.password && !config.google_client_id && (
          <p className="a-msg a-msg--err">No sign-in method is configured. Set ADMIN_USERNAME and ADMIN_PASSWORD in the .env file and restart the backend.</p>
        )}
        {error && (
          <p className="a-msg a-msg--err" role="alert">
            {error}
          </p>
        )}
        {config?.password !== false && (
          <button className="a-btn a-btn--primary" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        )}
        <Link to="/" className="a-link">
          ← Back to the portfolio
        </Link>
      </form>
    </main>
  )
}

/* ───────────── Analytics ───────────── */

interface Analytics {
  total: number
  sessions: number
  voice: number
  modes: Record<string, number>
  median_latency_ms: number | null
  timeline: { date: string; count: number }[]
  top_sources: [string, number][]
  recent: { at: string; question: string | null; mode: string; latency_ms: number; input: string }[]
}

const MODE_LABEL: Record<string, string> = {
  llm: 'Answered by model',
  fallback: 'Quoted facts (model offline)',
  refusal: 'Declined (off-topic / unknown)',
  greeting: 'Greetings',
}

function Overview() {
  const [data, setData] = useState<Analytics | null>(null)
  const [days, setDays] = useState(30)
  const [caps, setCaps] = useState<Record<string, unknown> | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    adminFetch<Analytics>(`/api/admin/analytics?days=${days}`).then(setData, (e) => setError(describeError(e)))
    adminFetch<Record<string, unknown>>('/api/capabilities').then(setCaps, () => setCaps(null))
  }, [days])

  const max = Math.max(1, ...(data?.timeline.map((t) => t.count) ?? [1]))

  return (
    <div className="a-editor">
      <header className="a-page-head">
        <div>
          <h1>Overview</h1>
          <p className="a-muted">SHIRA conversations and service status.</p>
        </div>
        <div className="a-actions">
          <select value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Time range">
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
          </select>
        </div>
      </header>
      {error && <p className="a-msg a-msg--err">{error}</p>}

      {caps && (
        <div className="a-status">
          {[
            ['Language model', caps.llm ? `Online · ${caps.model}` : 'Offline — SHIRA quotes facts only'],
            ['Semantic search', caps.embeddings ? 'Embeddings on' : 'Keyword (BM25) only'],
            ['Server speech-to-text', caps.stt ? 'Whisper on' : 'Browser fallback'],
            ['Server text-to-speech', caps.tts ? 'Piper on' : 'Browser fallback'],
            ['Resume PDF', caps.resume ? 'Uploaded' : 'Using static file'],
          ].map(([k, v]) => (
            <div key={k as string} className="a-stat">
              <span className="a-label">{k as string}</span>
              <span>{v as string}</span>
            </div>
          ))}
        </div>
      )}

      {data && (
        <>
          <div className="a-kpis">
            <div className="a-kpi">
              <span className="a-kpi__n">{data.total}</span>
              <span className="a-label">Questions</span>
            </div>
            <div className="a-kpi">
              <span className="a-kpi__n">{data.sessions}</span>
              <span className="a-label">Conversations</span>
            </div>
            <div className="a-kpi">
              <span className="a-kpi__n">{data.voice}</span>
              <span className="a-label">By voice</span>
            </div>
            <div className="a-kpi">
              <span className="a-kpi__n">{data.median_latency_ms != null ? `${(data.median_latency_ms / 1000).toFixed(1)}s` : '—'}</span>
              <span className="a-label">Median answer time</span>
            </div>
          </div>

          <section className="a-card">
            <h2>Questions per day</h2>
            <div className="a-bars" role="img" aria-label={`Questions per day over the last ${days} days`}>
              {data.timeline.map((t) => (
                <div key={t.date} className="a-bar" title={`${t.date}: ${t.count}`}>
                  <span style={{ height: `${(t.count / max) * 100}%` }} />
                </div>
              ))}
            </div>
          </section>

          <div className="a-grid2">
            <section className="a-card">
              <h2>How SHIRA answered</h2>
              {Object.keys(data.modes).length === 0 && <p className="a-muted">No conversations yet.</p>}
              <ul className="a-rows">
                {Object.entries(data.modes).map(([m, n]) => (
                  <li key={m}>
                    <span>{MODE_LABEL[m] ?? m}</span>
                    <span className="mono">{n}</span>
                  </li>
                ))}
              </ul>
            </section>
            <section className="a-card">
              <h2>Most used knowledge</h2>
              {data.top_sources.length === 0 && <p className="a-muted">No data yet.</p>}
              <ul className="a-rows">
                {data.top_sources.map(([s, n]) => (
                  <li key={s}>
                    <span>{s}</span>
                    <span className="mono">{n}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <section className="a-card">
            <h2>Recent questions</h2>
            {data.recent.length === 0 && <p className="a-muted">No questions yet.</p>}
            <ul className="a-rows a-rows--recent">
              {data.recent.map((r, i) => (
                <li key={i}>
                  <span>{r.question ?? <em className="a-muted">(text not stored)</em>}</span>
                  <span className="a-muted mono">
                    {r.mode} · {r.input} · {new Date(r.at).toLocaleString()}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  )
}

/* ───────────── Knowledge base ───────────── */

interface Doc {
  id: number
  title: string
  body: string
  updated_at: string | null
}

function Knowledge() {
  const [docs, setDocs] = useState<Doc[]>([])
  const [stats, setStats] = useState({ chunks: 0, embedded: 0 })
  const [editing, setEditing] = useState<Partial<Doc> | null>(null)
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  const load = useCallback(() => {
    adminFetch<{ docs: Doc[]; chunks: number; embedded: number }>('/api/admin/knowledge').then(
      (r) => {
        setDocs(r.docs)
        setStats({ chunks: r.chunks, embedded: r.embedded })
      },
      (e) => setMsg({ kind: 'err', text: describeError(e) }),
    )
  }, [])
  useEffect(load, [load])

  const save = async () => {
    if (!editing) return
    try {
      const body = JSON.stringify({ title: editing.title ?? '', body: editing.body ?? '' })
      if (editing.id) await adminFetch(`/api/admin/knowledge/${editing.id}`, { method: 'PUT', body })
      else await adminFetch('/api/admin/knowledge', { method: 'POST', body })
      setEditing(null)
      setMsg({ kind: 'ok', text: 'Saved. SHIRA’s index is rebuilding.' })
      setTimeout(load, 800)
    } catch (e) {
      setMsg({ kind: 'err', text: describeError(e) })
    }
  }

  const remove = async (d: Doc) => {
    if (!confirm(`Delete “${d.title}”? SHIRA will no longer use it.`)) return
    try {
      await adminFetch(`/api/admin/knowledge/${d.id}`, { method: 'DELETE' })
      setTimeout(load, 500)
    } catch (e) {
      setMsg({ kind: 'err', text: describeError(e) })
    }
  }

  const reindex = async () => {
    try {
      const r = await adminFetch<{ chunks: number }>('/api/admin/knowledge/reindex', { method: 'POST' })
      setMsg({ kind: 'ok', text: `Index rebuilt: ${r.chunks} chunks.` })
      load()
    } catch (e) {
      setMsg({ kind: 'err', text: describeError(e) })
    }
  }

  return (
    <div className="a-editor">
      <header className="a-page-head">
        <div>
          <h1>Knowledge base</h1>
          <p className="a-muted">
            SHIRA answers from your portfolio content plus these documents. {stats.chunks} chunks indexed
            {stats.embedded ? `, ${stats.embedded} with embeddings` : ' (keyword search)'}.
          </p>
        </div>
        <div className="a-actions">
          <button className="a-btn a-btn--ghost" onClick={reindex}>
            Rebuild index
          </button>
          <button className="a-btn a-btn--primary" onClick={() => setEditing({ title: '', body: '' })}>
            + New document
          </button>
        </div>
      </header>
      {msg && <p className={`a-msg a-msg--${msg.kind}`}>{msg.text}</p>}
      <p className="a-callout">Only add information that is true and that you are happy for SHIRA to repeat to anyone who asks.</p>

      {editing && (
        <section className="a-card">
          <div className="a-field">
            <label className="a-label" htmlFor="kt">
              Title
            </label>
            <input id="kt" value={editing.title ?? ''} onChange={(e) => setEditing({ ...editing, title: e.target.value })} />
          </div>
          <div className="a-field">
            <label className="a-label" htmlFor="kb">
              Content
            </label>
            <textarea id="kb" rows={10} value={editing.body ?? ''} onChange={(e) => setEditing({ ...editing, body: e.target.value })} />
          </div>
          <div className="a-actions">
            <button className="a-btn a-btn--ghost" onClick={() => setEditing(null)}>
              Cancel
            </button>
            <button className="a-btn a-btn--primary" onClick={save} disabled={!editing.title?.trim() || !editing.body?.trim()}>
              Save document
            </button>
          </div>
        </section>
      )}

      <ul className="a-docs">
        {docs.length === 0 && !editing && <li className="a-muted">No extra documents yet.</li>}
        {docs.map((d) => (
          <li key={d.id} className="a-card">
            <div className="a-doc__head">
              <h2>{d.title}</h2>
              <div className="a-actions">
                <button className="a-btn a-btn--ghost" onClick={() => setEditing(d)}>
                  Edit
                </button>
                <button className="a-btn a-btn--ghost" onClick={() => remove(d)}>
                  Delete
                </button>
              </div>
            </div>
            <p className="a-doc__body">{d.body.length > 280 ? d.body.slice(0, 280) + '…' : d.body}</p>
          </li>
        ))}
      </ul>
    </div>
  )
}

/* ───────────── Resume file ───────────── */

function ResumeFilePage() {
  const [info, setInfo] = useState<{ uploaded: boolean; filename: string | null; size: number; uploaded_at: string | null } | null>(null)
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const load = useCallback(() => {
    adminFetch<typeof info>('/api/admin/resume').then(setInfo, (e) => setMsg({ kind: 'err', text: describeError(e) }))
  }, [])
  useEffect(load, [load])

  const upload = async (file: File) => {
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) return setMsg({ kind: 'err', text: 'Please choose a PDF.' })
    if (file.size > 5 * 1024 * 1024) return setMsg({ kind: 'err', text: 'The PDF must be 5 MB or smaller.' })
    setBusy(true)
    try {
      const form = new FormData()
      form.append('file', file)
      await adminFetch('/api/admin/resume', { method: 'POST', body: form })
      setMsg({ kind: 'ok', text: 'Resume uploaded. Visitors now download this file.' })
      load()
    } catch (e) {
      setMsg({ kind: 'err', text: describeError(e) })
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!confirm('Remove the uploaded resume? The site falls back to the static file in frontend/public.')) return
    await adminFetch('/api/admin/resume', { method: 'DELETE' }).catch((e) => setMsg({ kind: 'err', text: describeError(e) }))
    load()
  }

  return (
    <div className="a-editor">
      <header className="a-page-head">
        <div>
          <h1>Resume file</h1>
          <p className="a-muted">Upload the PDF visitors download. Stored in the database, so it survives redeploys.</p>
        </div>
      </header>
      {msg && <p className={`a-msg a-msg--${msg.kind}`}>{msg.text}</p>}
      <section className="a-card">
        {info?.uploaded ? (
          <p>
            Current file: <strong>{info.filename}</strong> · {(info.size / 1024).toFixed(0)} KB · uploaded{' '}
            {info.uploaded_at ? new Date(info.uploaded_at).toLocaleString() : ''}
          </p>
        ) : (
          <p className="a-muted">No PDF uploaded — the site serves the static file bundled with the frontend.</p>
        )}
        <div className="a-actions">
          <label className="a-btn a-btn--primary">
            {busy ? 'Uploading…' : 'Choose PDF…'}
            <input type="file" accept="application/pdf,.pdf" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} disabled={busy} />
          </label>
          {info?.uploaded && (
            <>
              <a className="a-btn a-btn--ghost" href={apiUrl('/api/resume')} target="_blank" rel="noreferrer">
                Preview
              </a>
              <button className="a-btn a-btn--ghost" onClick={remove}>
                Remove
              </button>
            </>
          )}
        </div>
      </section>
    </div>
  )
}

/* ───────────── Shell ───────────── */

function Shell({ onLogout }: { onLogout: () => void }) {
  const [content, setContent] = useState<PortfolioContent | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    adminFetch<PortfolioContent>('/api/admin/content').then(setContent, (e) => setError(describeError(e)))
  }, [])

  return (
    <div className="a-shell">
      <aside className="a-side">
        <Link to="/" className="a-brand">
          <span className="a-brand__name">{content?.profile.name ?? 'Portfolio'}</span>
          <span className="a-eyebrow">Admin</span>
        </Link>
        <nav className="a-nav" aria-label="Admin sections">
          <NavLink to="/admin" end>
            Overview
          </NavLink>
          <p className="a-nav__group">Content</p>
          {SPECS.map((s) => (
            <NavLink key={s.key} to={`/admin/${s.key}`}>
              {s.title}
            </NavLink>
          ))}
          <p className="a-nav__group">Files &amp; AI</p>
          <NavLink to="/admin/resume-file">Resume file</NavLink>
          <NavLink to="/admin/knowledge">Knowledge base</NavLink>
        </nav>
        <div className="a-side__foot">
          <a href="/" target="_blank" rel="noreferrer" className="a-link">
            View site ↗
          </a>
          <button className="a-link" onClick={onLogout}>
            Sign out
          </button>
        </div>
      </aside>
      <main className="a-main">
        {error && <p className="a-msg a-msg--err">{error}</p>}
        <Routes>
          <Route index element={<Overview />} />
          <Route path="knowledge" element={<Knowledge />} />
          <Route path="resume-file" element={<ResumeFilePage />} />
          {content &&
            SPECS.map((s) => (
              <Route
                key={s.key}
                path={s.key}
                element={<SectionEditor spec={s} initial={content[s.key]} onSaved={(data) => setContent({ ...content, [s.key]: data } as PortfolioContent)} />}
              />
            ))}
          <Route path="*" element={content ? <Navigate to="/admin" replace /> : null} />
        </Routes>
      </main>
    </div>
  )
}

export default function AdminApp() {
  const [authed, setAuthed] = useState(() => !!getToken())
  const navigate = useNavigate()

  useEffect(() => {
    document.title = 'Admin — Portfolio'
    document.body.classList.remove('is-world')
    document.body.style.overflow = ''
    setUnauthorizedHandler(() => setAuthed(false))
  }, [])

  const logout = () => {
    clearToken()
    setAuthed(false)
    navigate('/admin')
  }

  return authed ? <Shell onLogout={logout} /> : <Login onDone={() => setAuthed(true)} />
}
