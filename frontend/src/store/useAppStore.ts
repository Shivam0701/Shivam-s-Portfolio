import { create } from 'zustand'
import type { Capabilities } from '../lib/api'
import { seedContent } from '../lib/api'
import type { PortfolioContent } from '../data/types'
import { hasWebGL, prefersReducedMotion, suggestLowQuality } from '../lib/device'

export type StationId =
  | 'about'
  | 'experience'
  | 'skills'
  | 'projects'
  | 'education'
  | 'certifications'
  | 'resume'
  | 'contact'

export type ViewMode = 'world' | 'classic'
export type Quality = 'high' | 'low'

export interface Toast {
  id: number
  title: string
  body?: string
}

interface AppState {
  content: PortfolioContent
  contentSource: 'api' | 'seed'
  capabilities: Capabilities | null
  apiOnline: boolean

  webgl: boolean
  mode: ViewMode
  quality: Quality
  reducedMotion: boolean

  station: StationId | null
  hovered: StationId | null
  projectId: string | null
  shiraOpen: boolean
  worldReady: boolean
  maintenance: boolean
  toasts: Toast[]

  setContent: (c: PortfolioContent, source: 'api' | 'seed') => void
  setCapabilities: (c: Capabilities | null) => void
  setMode: (m: ViewMode) => void
  setQuality: (q: Quality) => void
  setReducedMotion: (v: boolean) => void
  openStation: (s: StationId, projectId?: string | null) => void
  closeStation: () => void
  setHovered: (s: StationId | null) => void
  setProject: (id: string | null) => void
  setShiraOpen: (v: boolean) => void
  setWorldReady: (v: boolean) => void
  toggleMaintenance: () => void
  pushToast: (t: Omit<Toast, 'id'>) => void
  dismissToast: (id: number) => void
}

const stored = (key: string) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
const persist = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* storage unavailable */
  }
}

const webgl = typeof window !== 'undefined' ? hasWebGL() : false
const initialMode: ViewMode = !webgl ? 'classic' : stored('sr.mode') === 'classic' ? 'classic' : 'world'
const storedQuality = stored('sr.quality') as Quality | null
const initialQuality: Quality = storedQuality ?? (suggestLowQuality() ? 'low' : 'high')

let toastId = 0

export const useAppStore = create<AppState>((set, get) => ({
  content: seedContent,
  contentSource: 'seed',
  capabilities: null,
  apiOnline: false,

  webgl,
  mode: initialMode,
  quality: initialQuality,
  reducedMotion: prefersReducedMotion(),

  station: null,
  hovered: null,
  projectId: null,
  shiraOpen: false,
  worldReady: false,
  maintenance: false,
  toasts: [],

  setContent: (content, contentSource) => set({ content, contentSource }),
  setCapabilities: (capabilities) => set({ capabilities, apiOnline: !!capabilities }),
  setMode: (mode) => {
    if (mode === 'world' && !get().webgl) return
    persist('sr.mode', mode)
    // Leaving the world closes any open station so its panel doesn't linger.
    set(mode === 'classic' ? { mode, station: null, hovered: null } : { mode })
  },
  setQuality: (quality) => {
    persist('sr.quality', quality)
    set({ quality })
  },
  setReducedMotion: (reducedMotion) => set({ reducedMotion }),
  openStation: (station, projectId = null) => set({ station, projectId, shiraOpen: false }),
  closeStation: () => set({ station: null, projectId: null }),
  setHovered: (hovered) => set({ hovered }),
  setProject: (projectId) => set({ projectId }),
  setShiraOpen: (shiraOpen) => set({ shiraOpen }),
  setWorldReady: (worldReady) => set({ worldReady }),
  toggleMaintenance: () => set({ maintenance: !get().maintenance }),
  pushToast: (t) => {
    const id = ++toastId
    set({ toasts: [...get().toasts, { ...t, id }] })
    setTimeout(() => get().dismissToast(id), 6500)
  },
  dismissToast: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
}))

export const STATIONS: { id: StationId; label: string; hint: string; index: string }[] = [
  { id: 'about', label: 'About', hint: 'The workstation', index: '01' },
  { id: 'experience', label: 'Experience', hint: 'The server rack', index: '02' },
  { id: 'skills', label: 'Skills', hint: 'The constellation', index: '03' },
  { id: 'projects', label: 'Projects', hint: 'The portals', index: '04' },
  { id: 'education', label: 'Education', hint: 'The archive', index: '05' },
  { id: 'certifications', label: 'Certifications', hint: 'The plaques', index: '06' },
  { id: 'resume', label: 'Resume', hint: 'The press', index: '07' },
  { id: 'contact', label: 'Contact', hint: 'The beacon', index: '08' },
]

if (import.meta.env.DEV && typeof window !== 'undefined') {
  ;(window as unknown as { __app: typeof useAppStore }).__app = useAppStore
}
