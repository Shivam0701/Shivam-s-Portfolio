/**
 * Mutable animation state shared between the speech engine and the avatar.
 * Kept outside React so audio callbacks can drive the face at 60fps without re-renders.
 */
export type ShiraMode = 'idle' | 'listening' | 'thinking' | 'speaking'

export const face = {
  mode: 'idle' as ShiraMode,
  /** 0 = closed, 1 = fully open */
  mouthOpen: 0,
  /** -1 = rounded (o/u), +1 = wide (i/e) */
  mouthWide: 0,
  /** microphone input level while listening, 0..1 */
  inputLevel: 0,
  /** set when a sentence starts, used for small emphasis nods */
  emphasis: 0,
  /** a full smile is shown until this time (performance.now() ms) */
  smileUntil: 0,
  /** eyebrow raise impulse, 1 → decays to 0 ("I'm listening / curious") */
  browPulse: 0,
}

/** Short expressions triggered by the conversation. */
export function express(kind: 'smile' | 'curious', seconds = 2.6) {
  if (kind === 'smile') face.smileUntil = performance.now() + seconds * 1000
  else face.browPulse = 1
}

/** Map a character to a mouth shape — a light-weight viseme approximation. */
export function visemeFor(ch: string): { open: number; wide: number } {
  switch (ch.toLowerCase()) {
    case 'a':
      return { open: 0.9, wide: 0.15 }
    case 'e':
      return { open: 0.55, wide: 0.6 }
    case 'i':
    case 'y':
      return { open: 0.35, wide: 0.85 }
    case 'o':
      return { open: 0.7, wide: -0.65 }
    case 'u':
    case 'w':
    case 'q':
      return { open: 0.38, wide: -0.85 }
    case 'm':
    case 'b':
    case 'p':
      return { open: 0.0, wide: 0.05 }
    case 'f':
    case 'v':
      return { open: 0.14, wide: 0.25 }
    case 'l':
    case 't':
    case 'd':
    case 'n':
      return { open: 0.28, wide: 0.3 }
    case 's':
    case 'z':
    case 'c':
    case 'x':
      return { open: 0.18, wide: 0.55 }
    case 'r':
      return { open: 0.3, wide: -0.3 }
    case 'h':
    case 'k':
    case 'g':
      return { open: 0.45, wide: 0.2 }
    case 'j':
      return { open: 0.3, wide: -0.2 }
    case ' ':
      return { open: 0.06, wide: 0 }
    default:
      return /[.,;:!?]/.test(ch) ? { open: 0, wide: 0 } : { open: 0.25, wide: 0.1 }
  }
}
