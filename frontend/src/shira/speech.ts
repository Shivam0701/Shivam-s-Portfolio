import { apiUrl } from '../lib/api'
import { face, visemeFor } from './faceState'

/* ───────────────────────── Text-to-speech ─────────────────────────
 * Two engines behind one queue:
 *  - "server": Piper (or any TTS) via POST /api/shira/speak → WAV. Mouth follows the real
 *              audio amplitude, shaped by the text's vowels.
 *  - "browser": the Web Speech API. Mouth follows a character timeline that is re-synced
 *              on every word boundary event the browser reports.
 */

type Engine = 'server' | 'browser'

/* Accent of the browser voice. Which voices exist depends on the visitor's device and browser,
   so each accent lists known voice names first, then any voice for that locale, then a fallback. */
export type Accent = 'indian' | 'american' | 'british'

export const ACCENTS: Record<Accent, { label: string; lang: string; names: RegExp; locale: RegExp; fallback?: RegExp }> = {
  indian: {
    label: 'Indian',
    lang: 'en-IN',
    names: /Neerja|Heera|Swara|Kajal|Aditi|Ravi|Prabhat|Rishi|English \(India\)/i,
    locale: /^en[-_]IN/i,
    fallback: /^hi[-_]IN/i, // a Hindi voice still reads English and Hinglish with an Indian accent
  },
  american: { label: 'American', lang: 'en-US', names: /Aria|Jenny|Michelle|Ana\b|Zira|Samantha|Google US English/i, locale: /^en[-_]US/i },
  british: { label: 'British', lang: 'en-GB', names: /Sonia|Libby|Hazel|Maisie|Google UK English Female|Serena|Kate|Martha/i, locale: /^en[-_]GB/i },
}

const FEMALE = /female|Neerja|Heera|Swara|Kajal|Aditi|Aria|Jenny|Michelle|Ana\b|Zira|Samantha|Sonia|Libby|Hazel|Maisie|Serena|Kate|Martha|Natasha/i

function pickVoice(accent: Accent): { voice: SpeechSynthesisVoice | null; matched: boolean } {
  const voices = speechSynthesis.getVoices()
  const a = ACCENTS[accent]
  const local = voices.filter((v) => a.locale.test(v.lang))
  const pick =
    local.find((v) => a.names.test(v.name)) ??
    local.find((v) => FEMALE.test(v.name)) ??
    local[0] ??
    voices.find((v) => a.names.test(v.name))
  if (pick) return { voice: pick, matched: true }
  const fb = a.fallback ? voices.filter((v) => a.fallback!.test(v.lang)) : []
  if (fb.length) return { voice: fb.find((v) => FEMALE.test(v.name)) ?? fb[0], matched: true }
  return { voice: voices.find((v) => v.lang.startsWith('en') && FEMALE.test(v.name)) ?? voices.find((v) => v.lang.startsWith('en')) ?? null, matched: false }
}

interface Track {
  text: string
  start: number
  duration: number
  /** char index anchor for browser boundary events */
  anchorChar: number
  anchorTime: number
  cps: number
}

class Speaker {
  engine: Engine = 'browser'
  private queue: string[] = []
  private playing = false
  private track: Track | null = null
  private ctx: AudioContext | null = null
  private analyser: AnalyserNode | null = null
  private source: AudioBufferSourceNode | null = null
  private buf = new Uint8Array(1024)
  private raf = 0
  private generation = 0
  private voice: SpeechSynthesisVoice | null = null
  accent: Accent = 'indian'
  /** Name of the browser voice in use, and whether it really has the chosen accent. */
  voiceInfo: { name: string; matched: boolean } | null = null
  onVoiceChange: (() => void) | null = null
  onIdle: (() => void) | null = null
  onStart: (() => void) | null = null

  constructor() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      this.pick()
      speechSynthesis.addEventListener?.('voiceschanged', () => this.pick())
    }
  }

  private pick() {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
    const { voice, matched } = pickVoice(this.accent)
    this.voice = voice
    this.voiceInfo = voice ? { name: voice.name.replace(/^Microsoft |\s*Online \(Natural\)| - .*$/g, ''), matched } : null
    this.onVoiceChange?.()
  }

  setAccent(accent: Accent) {
    if (accent === this.accent && this.voice) return
    this.accent = accent
    this.stop()
    this.pick()
  }

  get available() {
    return this.engine === 'server' || (typeof window !== 'undefined' && 'speechSynthesis' in window)
  }

  get busy() {
    return this.playing || this.queue.length > 0
  }

  enqueue(sentence: string) {
    const clean = sentence.replace(/[*_`#>]/g, '').replace(/\s+/g, ' ').trim()
    if (!clean) return
    this.queue.push(clean)
    if (!this.playing) void this.next()
  }

  stop() {
    this.generation++
    this.queue = []
    this.playing = false
    this.track = null
    try {
      this.source?.stop()
    } catch {
      /* already stopped */
    }
    this.source = null
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) speechSynthesis.cancel()
    cancelAnimationFrame(this.raf)
    face.mouthOpen = 0
    face.mouthWide = 0
  }

  private async next() {
    const text = this.queue.shift()
    if (!text) {
      this.playing = false
      this.track = null
      cancelAnimationFrame(this.raf)
      face.mouthOpen = 0
      this.onIdle?.()
      return
    }
    this.playing = true
    const gen = this.generation
    this.onStart?.()
    face.emphasis = 1
    try {
      if (this.engine === 'server') await this.playServer(text, gen)
      else await this.playBrowser(text, gen)
    } catch {
      // Server TTS failed → fall back to the browser for the rest of the session.
      if (this.engine === 'server') {
        this.engine = 'browser'
        if (gen === this.generation) await this.playBrowser(text, gen).catch(() => {})
      }
    }
    if (gen === this.generation) void this.next()
  }

  private loop = () => {
    const tr = this.track
    if (tr) {
      const now = performance.now()
      let open = 0
      let wide = 0
      const idx = Math.floor(tr.anchorChar + ((now - tr.anchorTime) / 1000) * tr.cps)
      const ch = tr.text[Math.min(tr.text.length - 1, Math.max(0, idx))] ?? ' '
      const v = idx < tr.text.length ? visemeFor(ch) : { open: 0, wide: 0 }
      open = v.open
      wide = v.wide
      if (this.analyser) {
        this.analyser.getByteTimeDomainData(this.buf)
        let sum = 0
        for (let i = 0; i < this.buf.length; i++) {
          const s = (this.buf[i] - 128) / 128
          sum += s * s
        }
        const rms = Math.sqrt(sum / this.buf.length)
        const level = Math.min(1, rms * 5.5)
        open = level * (0.55 + 0.45 * v.open)
      }
      face.mouthOpen += (open - face.mouthOpen) * 0.35
      face.mouthWide += (wide - face.mouthWide) * 0.25
    }
    this.raf = requestAnimationFrame(this.loop)
  }

  private startTrack(text: string, durationSec: number) {
    const now = performance.now()
    this.track = {
      text,
      start: now,
      duration: durationSec,
      anchorChar: 0,
      anchorTime: now,
      cps: text.length / Math.max(0.5, durationSec),
    }
    cancelAnimationFrame(this.raf)
    this.raf = requestAnimationFrame(this.loop)
  }

  private playBrowser(text: string, gen: number) {
    return new Promise<void>((resolve, reject) => {
      if (!('speechSynthesis' in window)) return reject(new Error('no speech synthesis'))
      const u = new SpeechSynthesisUtterance(text)
      if (this.voice) u.voice = this.voice
      u.lang = this.voice?.lang ?? ACCENTS[this.accent].lang
      u.rate = 1.0
      u.pitch = 1.04
      this.analyser = null
      u.onstart = () => this.startTrack(text, text.length / 14.5)
      u.onboundary = (e) => {
        if (this.track && gen === this.generation) {
          this.track.anchorChar = e.charIndex
          this.track.anchorTime = performance.now()
        }
      }
      u.onend = () => resolve()
      u.onerror = (e) => (e.error === 'interrupted' || e.error === 'canceled' ? resolve() : reject(e))
      speechSynthesis.speak(u)
    })
  }

  private async playServer(text: string, gen: number) {
    const res = await fetch(apiUrl('/api/shira/speak'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    })
    if (!res.ok) throw new Error(`TTS ${res.status}`)
    const data = await res.arrayBuffer()
    if (gen !== this.generation) return
    this.ctx ??= new AudioContext()
    if (this.ctx.state === 'suspended') await this.ctx.resume()
    const audio = await this.ctx.decodeAudioData(data)
    if (gen !== this.generation) return
    const src = this.ctx.createBufferSource()
    src.buffer = audio
    const an = this.ctx.createAnalyser()
    an.fftSize = 1024
    src.connect(an)
    an.connect(this.ctx.destination)
    this.analyser = an
    this.source = src
    this.startTrack(text, audio.duration)
    await new Promise<void>((resolve) => {
      src.onended = () => resolve()
      src.start()
    })
  }
}

export const speaker = new Speaker()

/* ───────────────────────── Speech-to-text ─────────────────────────
 *  - "server": records with MediaRecorder and posts to /api/shira/transcribe (faster-whisper).
 *  - "browser": the Web Speech API's SpeechRecognition (Chrome / Edge / Safari).
 */

interface SpeechRecognitionLike {
  lang: string
  interimResults: boolean
  continuous: boolean
  start(): void
  stop(): void
  abort(): void
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
}

const SR = (typeof window !== 'undefined' &&
  ((window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike }).SpeechRecognition ??
    (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike }).webkitSpeechRecognition)) as
  | (new () => SpeechRecognitionLike)
  | undefined

export const browserSttAvailable = !!SR
export const recorderAvailable = typeof window !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined'

export interface ListenHandle {
  stop: () => void
  cancel: () => void
}

interface ListenCallbacks {
  onInterim?: (text: string) => void
  onFinal: (text: string) => void
  onError: (message: string) => void
  onEnd: () => void
}

function meter(stream: MediaStream) {
  const ctx = new AudioContext()
  const src = ctx.createMediaStreamSource(stream)
  const an = ctx.createAnalyser()
  an.fftSize = 512
  src.connect(an)
  const buf = new Uint8Array(an.fftSize)
  let raf = 0
  const tick = () => {
    an.getByteTimeDomainData(buf)
    let sum = 0
    for (let i = 0; i < buf.length; i++) {
      const s = (buf[i] - 128) / 128
      sum += s * s
    }
    face.inputLevel = Math.min(1, Math.sqrt(sum / buf.length) * 6)
    raf = requestAnimationFrame(tick)
  }
  tick()
  return () => {
    cancelAnimationFrame(raf)
    face.inputLevel = 0
    void ctx.close()
  }
}

/** `lang` follows the chosen accent (en-IN understands Indian English and Hinglish speech better). */
export function listenBrowser(cb: ListenCallbacks, lang = 'en-US'): ListenHandle {
  if (!SR) {
    cb.onError('Voice input is not supported in this browser.')
    cb.onEnd()
    return { stop() {}, cancel() {} }
  }
  const rec = new SR()
  rec.lang = lang
  rec.interimResults = true
  rec.continuous = false
  let finalText = ''
  let cancelled = false
  rec.onresult = (e) => {
    let interim = ''
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i]
      if (r.isFinal) finalText += r[0].transcript
      else interim += r[0].transcript
    }
    cb.onInterim?.((finalText + ' ' + interim).trim())
  }
  rec.onerror = (e) => {
    if (e.error !== 'aborted' && e.error !== 'no-speech') cb.onError(e.error === 'not-allowed' ? 'Microphone permission was denied.' : `Voice input error: ${e.error}`)
  }
  rec.onend = () => {
    if (!cancelled && finalText.trim()) cb.onFinal(finalText.trim())
    cb.onEnd()
  }
  rec.start()
  // Level meter for the listening animation (best effort; failures are harmless).
  let stopMeter = () => {}
  navigator.mediaDevices
    ?.getUserMedia({ audio: true })
    .then((s) => {
      const m = meter(s)
      stopMeter = () => {
        m()
        s.getTracks().forEach((t) => t.stop())
      }
    })
    .catch(() => {})
  return {
    stop: () => {
      rec.stop()
      stopMeter()
    },
    cancel: () => {
      cancelled = true
      rec.abort()
      stopMeter()
    },
  }
}

export function listenServer(cb: ListenCallbacks): ListenHandle {
  let cancelled = false
  let recorder: MediaRecorder | null = null
  let stopMeter = () => {}
  let stream: MediaStream | null = null
  const chunks: Blob[] = []
  const maxTimer = setTimeout(() => recorder?.state === 'recording' && recorder.stop(), 20000)

  navigator.mediaDevices
    .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
    .then((s) => {
      stream = s
      stopMeter = meter(s)
      const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'].find((m) => MediaRecorder.isTypeSupported(m))
      recorder = new MediaRecorder(s, mime ? { mimeType: mime } : undefined)
      recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data)
      recorder.onstop = async () => {
        clearTimeout(maxTimer)
        stopMeter()
        stream?.getTracks().forEach((t) => t.stop())
        if (cancelled) return cb.onEnd()
        try {
          const blob = new Blob(chunks, { type: recorder?.mimeType || 'audio/webm' })
          const form = new FormData()
          form.append('audio', blob, 'speech.webm')
          cb.onInterim?.('Transcribing…')
          const res = await fetch(apiUrl('/api/shira/transcribe'), { method: 'POST', body: form })
          if (!res.ok) throw new Error(String(res.status))
          const { text } = (await res.json()) as { text: string }
          if (text?.trim()) cb.onFinal(text.trim())
          else cb.onError('I didn’t catch that — could you try again?')
        } catch {
          cb.onError('Transcription failed. You can type your question instead.')
        }
        cb.onEnd()
      }
      recorder.start()
    })
    .catch(() => {
      clearTimeout(maxTimer)
      cb.onError('Microphone permission was denied.')
      cb.onEnd()
    })

  return {
    stop: () => recorder?.state === 'recording' && recorder.stop(),
    cancel: () => {
      cancelled = true
      if (recorder?.state === 'recording') recorder.stop()
      else {
        stopMeter()
        stream?.getTracks().forEach((t) => t.stop())
      }
    },
  }
}
