import { AnimatePresence, motion } from 'framer-motion'
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { useAppStore } from '../store/useAppStore'
import { sessionId, streamChat, takeSentences, type ChatTurn, type ReplyLanguage } from './chat'
import { express, face, type ShiraMode } from './faceState'
import { offlineAnswer } from './offline'
import { LOOK_IDS } from './looks'
import { ACCENTS, browserSttAvailable, listenBrowser, listenServer, recorderAvailable, speaker, type Accent, type ListenHandle } from './speech'

const Avatar = lazy(() => import('./Avatar'))

interface Message extends ChatTurn {
  id: number
  sources?: string[]
  note?: string
}

const STATE_LABEL: Record<ShiraMode, string> = {
  idle: 'Ready',
  listening: 'Listening',
  thinking: 'Thinking',
  speaking: 'Speaking',
}

let msgId = 0
const HISTORY_KEY = 'shira.history'

function loadHistory(): Message[] {
  try {
    const raw = sessionStorage.getItem(HISTORY_KEY)
    if (!raw) return []
    const list = JSON.parse(raw) as Message[]
    msgId = list.reduce((m, x) => Math.max(m, x.id), 0)
    return list
  } catch {
    return []
  }
}

/** SHIRA — a full-screen conversation with Shivam's digital representative. */
function readPref<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const v = localStorage.getItem(key) as T | null
    return v && allowed.includes(v) ? v : fallback
  } catch {
    return fallback
  }
}

function savePref(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* ignore */
  }
}

const ACCENT_KEYS = ['indian', 'american', 'british'] as const
const LANG_OPTIONS: { value: ReplyLanguage; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'en', label: 'English' },
  { value: 'hinglish', label: 'Hinglish' },
]

export default function ShiraExperience() {
  const content = useAppStore((s) => s.content)
  const caps = useAppStore((s) => s.capabilities)
  const apiOnline = useAppStore((s) => s.apiOnline)
  const quality = useAppStore((s) => s.quality)
  const webgl = useAppStore((s) => s.webgl)
  const setShiraOpen = useAppStore((s) => s.setShiraOpen)

  const [messages, setMessages] = useState<Message[]>(loadHistory)
  const [input, setInput] = useState('')
  const [mode, setModeState] = useState<ShiraMode>('idle')
  const [voiceOn, setVoiceOn] = useState(() => {
    try {
      return localStorage.getItem('shira.voice') !== 'off'
    } catch {
      return true
    }
  })
  const [accent, setAccent] = useState<Accent>(() => readPref('shira.accent', ACCENT_KEYS, 'indian'))
  const [replyLang, setReplyLang] = useState<ReplyLanguage>(() => readPref('shira.lang', ['auto', 'en', 'hinglish'] as const, 'auto'))
  const [prefsOpen, setPrefsOpen] = useState(false)
  const [, setVoiceTick] = useState(0)
  const [interim, setInterim] = useState('')
  const [error, setError] = useState('')
  const listenRef = useRef<ListenHandle | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const logRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const sid = useRef(sessionId())

  const setMode = useCallback((m: ShiraMode) => {
    face.mode = m
    setModeState(m)
  }, [])

  // Browser voices load asynchronously; re-render when the chosen voice changes.
  useEffect(() => {
    speaker.onVoiceChange = () => setVoiceTick((n) => n + 1)
    speaker.setAccent(accent)
    return () => {
      speaker.onVoiceChange = null
    }
  }, [accent])

  // Engine selection follows what the backend reports.
  useEffect(() => {
    speaker.engine = caps?.tts ? 'server' : 'browser'
    speaker.onStart = () => setMode('speaking')
    speaker.onIdle = () => {
      if (!abortRef.current) setMode('idle')
    }
    return () => {
      speaker.stop()
      listenRef.current?.cancel()
      abortRef.current?.abort()
      face.mode = 'idle'
    }
  }, [caps?.tts, setMode])

  useEffect(() => {
    try {
      sessionStorage.setItem(HISTORY_KEY, JSON.stringify(messages.slice(-30)))
    } catch {
      /* ignore */
    }
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, interim])

  useEffect(() => {
    express('smile', 2.5) // a welcoming smile when the panel opens
    inputRef.current?.focus()
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = ''
    }
  }, [])

  const updateLast = (fn: (m: Message) => Message) => setMessages((list) => (list.length ? [...list.slice(0, -1), fn(list[list.length - 1])] : list))

  const ask = useCallback(
    async (question: string, inputMode: 'text' | 'voice' = 'text') => {
      const q = question.trim()
      if (!q || abortRef.current) return
      setError('')
      setInput('')
      speaker.stop()
      const history: ChatTurn[] = messages.map(({ role, content }) => ({ role, content }))
      setMessages((list) => [...list, { id: ++msgId, role: 'user', content: q }, { id: ++msgId, role: 'assistant', content: '' }])
      express('curious')
      setMode('thinking')

      const speak = (s: string) => voiceOn && speaker.available && speaker.enqueue(s)

      if (!apiOnline) {
        // Static deployment / backend down → quote verified facts only.
        await new Promise((r) => setTimeout(r, 450))
        const a = offlineAnswer(q, content, replyLang)
        updateLast((m) => ({ ...m, content: a.text, sources: a.sources, note: 'Offline mode · quoting verified profile data' }))
        if (voiceOn && speaker.available) takeSentences(a.text + ' ')[0].slice(0, 3).forEach(speak)
        else setMode('idle')
        return
      }

      const ctrl = new AbortController()
      abortRef.current = ctrl
      let full = ''
      let pending = ''
      try {
        for await (const ev of streamChat(q, history, sid.current, inputMode, ctrl.signal, replyLang)) {
          if (ev.type === 'meta') {
            if (ev.mode === 'greeting') express('smile', 3)
            updateLast((m) => ({
              ...m,
              sources: ev.sources,
              note: ev.mode === 'fallback' ? 'Model unavailable · quoting verified profile data' : undefined,
            }))
          } else if (ev.type === 'token') {
            full += ev.text
            pending += ev.text
            const [sentences, rest] = takeSentences(pending)
            pending = rest
            sentences.forEach(speak)
            updateLast((m) => ({ ...m, content: full }))
          } else if (ev.type === 'error') {
            setError(ev.message)
          }
        }
        if (pending.trim()) speak(pending.trim())
        if (!full.trim()) updateLast((m) => ({ ...m, content: 'I couldn’t form an answer just now. Please try asking again.' }))
      } catch (e) {
        if ((e as Error).name !== 'AbortError') {
          const a = offlineAnswer(q, content, replyLang)
          updateLast((m) => ({ ...m, content: a.text, sources: a.sources, note: 'Connection problem · quoting verified profile data' }))
        }
      } finally {
        abortRef.current = null
        if (!speaker.busy) setMode('idle')
      }
    },
    [apiOnline, content, messages, setMode, voiceOn, replyLang],
  )

  const startListening = () => {
    if (mode === 'listening') {
      listenRef.current?.stop()
      return
    }
    speaker.stop()
    setError('')
    setInterim('')
    setMode('listening')
    const useServer = !!caps?.stt && recorderAvailable
    const cb = {
      onInterim: (t: string) => setInterim(t),
      onFinal: (t: string) => {
        setInterim('')
        void ask(t, 'voice')
      },
      onError: (m: string) => setError(m),
      onEnd: () => {
        listenRef.current = null
        setInterim('')
        if (face.mode === 'listening') setMode('idle')
      },
    }
    listenRef.current = useServer ? listenServer(cb) : listenBrowser(cb, ACCENTS[accent].lang)
  }

  const stopAll = () => {
    abortRef.current?.abort()
    abortRef.current = null
    speaker.stop()
    listenRef.current?.cancel()
    setMode('idle')
  }

  const toggleVoice = () => {
    const v = !voiceOn
    setVoiceOn(v)
    if (!v) speaker.stop()
    try {
      localStorage.setItem('shira.voice', v ? 'on' : 'off')
    } catch {
      /* ignore */
    }
  }

  const chooseAccent = (a: Accent) => {
    setAccent(a)
    savePref('shira.accent', a)
  }

  const chooseLang = (l: ReplyLanguage) => {
    setReplyLang(l)
    savePref('shira.lang', l)
  }

  const testVoice = () => {
    speaker.stop()
    speaker.enqueue(
      replyLang === 'hinglish'
        ? 'Namaste! Main SHIRA hoon. Aap mujhse Shivam ke baare me kuch bhi pooch sakte hain.'
        : "Hi, I'm SHIRA. Ask me anything about Shivam's work, skills and projects.",
    )
  }

  const browserVoice = speaker.engine === 'browser'
  const voiceNote = !browserVoice
    ? 'Server voice in use'
    : !speaker.voiceInfo
      ? 'No voice available in this browser'
      : speaker.voiceInfo.matched
        ? `Voice: ${speaker.voiceInfo.name}`
        : `${ACCENTS[accent].label} voice not installed on this device · using ${speaker.voiceInfo.name}`

  const clear = () => {
    stopAll()
    setMessages([])
  }

  const micSupported = (!!caps?.stt && recorderAvailable) || browserSttAvailable
  const engineNote = !apiOnline ? 'Offline mode' : caps?.llm ? `Grounded answers${caps.model ? ' · ' + caps.model : ''}` : 'Model offline · quoting verified data'

  return (
    <motion.div
      className="shira"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shira-title"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
    >
      <div className="shira__stage">
        <div className={`shira__halo shira__halo--${mode}`} aria-hidden="true" />
        {webgl ? (
          <Suspense fallback={<div className="shira__avatar-fallback" aria-hidden="true" />}>
            <Avatar quality={quality} look={readPref('shira.look', LOOK_IDS, 'crystal')} />
          </Suspense>
        ) : (
          <div className="shira__avatar-fallback shira__avatar-fallback--static" aria-hidden="true">
            <span />
          </div>
        )}
        <div className="shira__ident">
          <p className="eyebrow">Personal digital intelligence</p>
          <h2 id="shira-title" className="display shira__name">
            SHIRA
          </h2>
          <p className={`shira__state shira__state--${mode}`} aria-live="polite">
            <span className="shira__state-dot" aria-hidden="true" />
            {STATE_LABEL[mode]}
          </p>
        </div>
      </div>

      <section className="shira__chat" aria-label="Conversation with SHIRA">
        <header className="shira__bar">
          <span className="mono muted small">{engineNote}</span>
          <div className="row">
            <button
              type="button"
              className="shira__tool"
              onClick={() => setPrefsOpen((o) => !o)}
              aria-expanded={prefsOpen}
              aria-controls="shira-prefs"
              title="Accent and reply language"
            >
              {ACCENTS[accent].label} · {LANG_OPTIONS.find((o) => o.value === replyLang)?.label}
            </button>
            <button type="button" className="shira__tool" onClick={toggleVoice} aria-pressed={voiceOn} title="Spoken replies">
              {voiceOn ? 'Voice on' : 'Voice off'}
            </button>
            {messages.length > 0 && (
              <button type="button" className="shira__tool" onClick={clear}>
                Clear
              </button>
            )}
            <button type="button" className="icon-btn" onClick={() => setShiraOpen(false)} aria-label="Close SHIRA and return to the portfolio">
              <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
                <path d="M4 4l10 10M14 4L4 14" stroke="currentColor" strokeWidth="1.4" />
              </svg>
            </button>
          </div>
        </header>

        {prefsOpen && (
          <div id="shira-prefs" className="shira__prefs">
            {browserVoice && (
              <div className="shira__pref" role="radiogroup" aria-label="Voice accent">
                <span className="eyebrow">Accent</span>
                <div className="seg">
                  {ACCENT_KEYS.map((a) => (
                    <button key={a} type="button" role="radio" aria-checked={accent === a} className="seg__btn" onClick={() => chooseAccent(a)}>
                      {ACCENTS[a].label}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="shira__pref" role="radiogroup" aria-label="Reply language">
              <span className="eyebrow">Reply in</span>
              <div className="seg">
                {LANG_OPTIONS.map((o) => (
                  <button key={o.value} type="button" role="radio" aria-checked={replyLang === o.value} className="seg__btn" onClick={() => chooseLang(o.value)}>
                    {o.label}
                  </button>
                ))}
              </div>
            </div>
            <p className="shira__prefs-note muted small">
              {replyLang === 'auto' ? 'Auto: SHIRA replies in the language you write in. Hinglish chalega!' : replyLang === 'hinglish' ? 'SHIRA Hinglish me jawab degi.' : 'SHIRA replies in English.'}
            </p>
            <div className="shira__prefs-foot">
              <span className="mono muted small">{voiceNote}</span>
              {speaker.available && (
                <button type="button" className="shira__tool" onClick={testVoice}>
                  Test voice
                </button>
              )}
            </div>
          </div>
        )}

        <div className="shira__log scroll-y" ref={logRef} aria-live="polite">
          <div className="msg msg--assistant">
            <p>{content.shira.greeting}</p>
          </div>
          {messages.length === 0 && (
            <div className="shira__suggest">
              {content.shira.suggestedQuestions.map((q) => (
                <button key={q} type="button" onClick={() => void ask(q)}>
                  {q}
                </button>
              ))}
            </div>
          )}
          <AnimatePresence initial={false}>
            {messages.map((m) => (
              <motion.div
                key={m.id}
                className={`msg msg--${m.role}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
              >
                {m.content ? (
                  m.content.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)
                ) : (
                  <p className="msg__thinking" aria-label="SHIRA is thinking">
                    <span />
                    <span />
                    <span />
                  </p>
                )}
                {(m.note || (m.sources && m.sources.length > 0)) && m.content && (
                  <p className="msg__meta">
                    {m.note && <span>{m.note}</span>}
                    {m.sources && m.sources.length > 0 && <span>Sources: {m.sources.join(' · ')}</span>}
                  </p>
                )}
              </motion.div>
            ))}
          </AnimatePresence>
          {interim && (
            <div className="msg msg--user msg--interim">
              <p>{interim}</p>
            </div>
          )}
        </div>

        {error && (
          <p className="shira__error" role="alert">
            {error}
          </p>
        )}

        <form
          className="shira__input"
          onSubmit={(e) => {
            e.preventDefault()
            void ask(input)
          }}
        >
          <textarea
            ref={inputRef}
            rows={1}
            value={input}
            maxLength={600}
            placeholder="Ask about Shivam — English ya Hinglish me…"
            aria-label="Your question for SHIRA"
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                void ask(input)
              }
            }}
          />
          {micSupported && (
            <button
              type="button"
              className={`shira__mic${mode === 'listening' ? ' is-on' : ''}`}
              onClick={startListening}
              aria-pressed={mode === 'listening'}
              aria-label={mode === 'listening' ? 'Stop listening' : 'Ask with your voice'}
              disabled={mode === 'thinking'}
            >
              <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
                <rect x="6.5" y="2" width="5" height="9" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.3" />
                <path d="M4 8.5a5 5 0 0010 0M9 13.5V16" fill="none" stroke="currentColor" strokeWidth="1.3" />
              </svg>
            </button>
          )}
          {mode === 'thinking' || mode === 'speaking' ? (
            <button type="button" className="btn" onClick={stopAll}>
              Stop
            </button>
          ) : (
            <button type="submit" className="btn btn--solid" disabled={!input.trim()}>
              Ask
            </button>
          )}
        </form>
        <p className="shira__disclaimer muted">
          SHIRA answers only from Shivam’s verified portfolio data and will say so when it doesn’t know.
        </p>
      </section>
    </motion.div>
  )
}
