import { useEffect, useId, useState } from 'react'
import { adminFetch, describeError } from './adminApi'
import type { Field, SectionSpec } from './specs'

type Obj = Record<string, unknown>

function ListField({ value, onChange, long }: { value: string[]; onChange: (v: string[]) => void; long?: boolean }) {
  const set = (i: number, v: string) => onChange(value.map((x, j) => (j === i ? v : x)))
  const move = (i: number, d: number) => {
    const j = i + d
    if (j < 0 || j >= value.length) return
    const next = [...value]
    ;[next[i], next[j]] = [next[j], next[i]]
    onChange(next)
  }
  return (
    <div className="a-list">
      {value.map((item, i) => (
        <div key={i} className="a-list__row">
          {long ? (
            <textarea rows={2} value={item} onChange={(e) => set(i, e.target.value)} />
          ) : (
            <input value={item} onChange={(e) => set(i, e.target.value)} />
          )}
          <div className="a-list__ops">
            <button type="button" onClick={() => move(i, -1)} aria-label="Move up" disabled={i === 0}>
              ↑
            </button>
            <button type="button" onClick={() => move(i, 1)} aria-label="Move down" disabled={i === value.length - 1}>
              ↓
            </button>
            <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label="Remove">
              ×
            </button>
          </div>
        </div>
      ))}
      <button type="button" className="a-link" onClick={() => onChange([...value, ''])}>
        + Add
      </button>
    </div>
  )
}

export function FieldInput({ field, value, onChange }: { field: Field; value: unknown; onChange: (v: unknown) => void }) {
  const fid = useId()
  let input
  switch (field.type) {
    case 'text':
      input = <input id={fid} value={(value as string) ?? ''} placeholder={field.placeholder} onChange={(e) => onChange(e.target.value)} />
      break
    case 'textarea':
      input = <textarea id={fid} rows={field.rows ?? 3} value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} />
      break
    case 'list':
      input = <ListField value={(value as string[]) ?? []} onChange={onChange} long={field.long} />
      break
    case 'bool':
      input = (
        <label className="a-check">
          <input id={fid} type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} /> Yes
        </label>
      )
      break
    case 'select':
      input = (
        <select id={fid} value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)}>
          {field.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )
      break
    case 'object': {
      const obj = (value as Obj) ?? {}
      input = (
        <div className="a-sub">
          {field.fields.map((f) => (
            <FieldInput key={f.key} field={f} value={obj[f.key]} onChange={(v) => onChange({ ...obj, [f.key]: v })} />
          ))}
        </div>
      )
    }
  }
  return (
    <div className="a-field">
      <label htmlFor={fid} className="a-label">
        {field.label}
      </label>
      {input}
      {'hint' in field && field.hint && <p className="a-hint">{field.hint}</p>}
    </div>
  )
}

/** Generic editor for one content section: loads, edits a draft, validates on the server, saves. */
export function SectionEditor({ spec, initial, onSaved }: { spec: SectionSpec; initial: unknown; onSaved: (data: unknown) => void }) {
  const [draft, setDraft] = useState<unknown>(() => structuredClone(initial))
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)
  const [open, setOpen] = useState<number | null>(0)
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial)

  useEffect(() => {
    setDraft(structuredClone(initial))
    setMsg(null)
  }, [initial])

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const save = async () => {
    setSaving(true)
    setMsg(null)
    try {
      const res = await adminFetch<{ data: unknown }>(`/api/admin/content/${spec.key}`, { method: 'PUT', body: JSON.stringify(draft) })
      onSaved(res.data)
      setMsg({ kind: 'ok', text: 'Saved. The site and SHIRA’s knowledge are updated.' })
    } catch (e) {
      setMsg({ kind: 'err', text: describeError(e) })
    } finally {
      setSaving(false)
    }
  }

  const reset = async () => {
    if (!confirm(`Replace “${spec.title}” with the original seed content? Your edits to this section will be lost.`)) return
    try {
      const res = await adminFetch<{ data: unknown }>(`/api/admin/content/${spec.key}/reset`, { method: 'POST' })
      onSaved(res.data)
      setMsg({ kind: 'ok', text: 'Section reset to the seed content.' })
    } catch (e) {
      setMsg({ kind: 'err', text: describeError(e) })
    }
  }

  let body
  if (spec.kind === 'object') {
    const obj = draft as Obj
    body = spec.fields.map((f) => <FieldInput key={f.key} field={f} value={obj[f.key]} onChange={(v) => setDraft({ ...obj, [f.key]: v })} />)
  } else {
    const items = draft as Obj[]
    const update = (i: number, v: Obj) => setDraft(items.map((x, j) => (j === i ? v : x)))
    const move = (i: number, d: number) => {
      const j = i + d
      if (j < 0 || j >= items.length) return
      const next = [...items]
      ;[next[i], next[j]] = [next[j], next[i]]
      setDraft(next)
      setOpen(j)
    }
    body = (
      <>
        {items.map((item, i) => (
          <section key={i} className={`a-item${open === i ? ' is-open' : ''}`}>
            <header className="a-item__head">
              <button type="button" className="a-item__toggle" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}>
                <span className="mono">{String(i + 1).padStart(2, '0')}</span> {(item[spec.titleKey] as string) || `Untitled ${spec.itemLabel}`}
              </button>
              <div className="a-list__ops">
                <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up">
                  ↑
                </button>
                <button type="button" onClick={() => move(i, 1)} disabled={i === items.length - 1} aria-label="Move down">
                  ↓
                </button>
                <button
                  type="button"
                  aria-label={`Remove ${spec.itemLabel}`}
                  onClick={() => confirm(`Remove this ${spec.itemLabel}?`) && setDraft(items.filter((_, j) => j !== i))}
                >
                  ×
                </button>
              </div>
            </header>
            {open === i && (
              <div className="a-item__body">
                {spec.fields.map((f) => (
                  <FieldInput key={f.key} field={f} value={item[f.key]} onChange={(v) => update(i, { ...item, [f.key]: v })} />
                ))}
              </div>
            )}
          </section>
        ))}
        <button
          type="button"
          className="a-btn"
          onClick={() => {
            setDraft([...items, spec.blank()])
            setOpen(items.length)
          }}
        >
          + Add {spec.itemLabel}
        </button>
      </>
    )
  }

  return (
    <div className="a-editor">
      <header className="a-page-head">
        <div>
          <h1>{spec.title}</h1>
          <p className="a-muted">{spec.intro}</p>
        </div>
        <div className="a-actions">
          <button type="button" className="a-btn a-btn--ghost" onClick={reset}>
            Reset to seed
          </button>
          <button type="button" className="a-btn a-btn--ghost" disabled={!dirty} onClick={() => setDraft(structuredClone(initial))}>
            Discard
          </button>
          <button type="button" className="a-btn a-btn--primary" disabled={!dirty || saving} onClick={save}>
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </header>
      {msg && (
        <p className={`a-msg a-msg--${msg.kind}`} role={msg.kind === 'err' ? 'alert' : 'status'}>
          {msg.text}
        </p>
      )}
      <div className="a-form">{body}</div>
    </div>
  )
}
