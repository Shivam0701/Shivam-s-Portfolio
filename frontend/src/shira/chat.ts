import { apiUrl } from '../lib/api'

export interface ChatTurn {
  role: 'user' | 'assistant'
  content: string
}

/** auto = reply in whatever the visitor wrote in (English or Hinglish). */
export type ReplyLanguage = 'auto' | 'en' | 'hinglish'

export type ChatEvent =
  | { type: 'meta'; mode: 'llm' | 'fallback' | 'refusal' | 'greeting'; lang?: 'en' | 'hinglish'; sources: string[] }
  | { type: 'token'; text: string }
  | { type: 'done' }
  | { type: 'error'; message: string }

/** Streams SHIRA's answer from the backend (Server-Sent Events over a POST). */
export async function* streamChat(
  message: string,
  history: ChatTurn[],
  sessionId: string,
  inputMode: 'text' | 'voice',
  signal: AbortSignal,
  language: ReplyLanguage = 'auto',
): AsyncGenerator<ChatEvent> {
  const res = await fetch(apiUrl('/api/shira/chat'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
    body: JSON.stringify({ message, history: history.slice(-8), session_id: sessionId, input_mode: inputMode, language }),
    signal,
  })
  if (res.status === 429) {
    yield { type: 'error', message: 'You’re asking faster than I can think — please wait a moment.' }
    return
  }
  if (!res.ok || !res.body) throw new Error(`chat ${res.status}`)

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    let idx
    while ((idx = buffer.indexOf('\n\n')) !== -1) {
      const raw = buffer.slice(0, idx)
      buffer = buffer.slice(idx + 2)
      const data = raw
        .split('\n')
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).trimStart())
        .join('\n')
      if (!data) continue
      try {
        yield JSON.parse(data) as ChatEvent
      } catch {
        /* ignore malformed event */
      }
    }
  }
}

export function sessionId() {
  try {
    let id = sessionStorage.getItem('shira.sid')
    if (!id) {
      id = crypto.randomUUID()
      sessionStorage.setItem('shira.sid', id)
    }
    return id
  } catch {
    return 'anon'
  }
}

/** Split streamed text into speakable sentences. Returns [complete sentences, remainder]. */
export function takeSentences(text: string): [string[], string] {
  const out: string[] = []
  // Only split when whitespace follows, so "7.55" or "B.Tech" mid-stream is never cut.
  const re = /[.!?]+(?=\s)|\n/g
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    const end = m.index + m[0].length
    const piece = text.slice(last, end).trim()
    if (piece) out.push(piece)
    last = end
  }
  return [out, text.slice(last)]
}
