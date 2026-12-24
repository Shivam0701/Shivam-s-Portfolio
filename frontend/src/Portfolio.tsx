import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { loadCapabilities, loadContent } from './lib/api'
import { useAppStore } from './store/useAppStore'
import { ClassicView } from './ui/ClassicView'
import { Hud } from './ui/Hud'
import { StationPanel } from './ui/StationPanel'
import { Toasts } from './ui/Toasts'
import { useKeyboardAndEggs } from './ui/useEasterEggs'

const World = lazy(() => import('./world/World'))
const ShiraExperience = lazy(() => import('./shira/ShiraExperience'))

class WorldBoundary extends Component<{ children: ReactNode; onError: () => void }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    this.props.onError()
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

function WorldIntro() {
  const profile = useAppStore((s) => s.content.profile)
  const station = useAppStore((s) => s.station)

  const setShiraOpen = useAppStore((s) => s.setShiraOpen)
  const openStation = useAppStore((s) => s.openStation)
  const visible = !station
  return (
    <section className={`intro${visible ? ' is-visible' : ''}`} aria-labelledby="intro-name" aria-hidden={!visible}>
      <p className="eyebrow">{profile.location} · Night shift</p>
      <h1 id="intro-name" className="display intro__name">
        {profile.name}
      </h1>
      <p className="intro__tag">{profile.tagline}</p>
      <div className="row">
        <button type="button" className="btn btn--solid" tabIndex={visible ? 0 : -1} onClick={() => openStation('about')}>
          Start the tour
        </button>
        <button type="button" className="btn" tabIndex={visible ? 0 : -1} onClick={() => setShiraOpen(true)}>
          Ask SHIRA
        </button>
      </div>
    </section>
  )
}

export default function Portfolio() {
  const mode = useAppStore((s) => s.mode)
  const shiraOpen = useAppStore((s) => s.shiraOpen)
  const setContent = useAppStore((s) => s.setContent)
  const setCapabilities = useAppStore((s) => s.setCapabilities)
  const setMode = useAppStore((s) => s.setMode)
  const pushToast = useAppStore((s) => s.pushToast)
  const setReducedMotion = useAppStore((s) => s.setReducedMotion)
  useKeyboardAndEggs()

  // Once the 3D world has loaded it stays mounted (hidden and paused in classic view):
  // tearing the Canvas down races drei's label roots in React 19, and switching back is instant.
  const [keepWorld, setKeepWorld] = useState(mode === 'world')
  if (mode === 'world' && !keepWorld) setKeepWorld(true)

  useEffect(() => {
    loadContent().then(({ content, source }) => setContent(content, source))
    loadCapabilities().then(setCapabilities)
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => setReducedMotion(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [setContent, setCapabilities, setReducedMotion])

  useEffect(() => {
    document.body.classList.toggle('is-world', mode === 'world')
    if (mode === 'classic') document.body.style.cursor = ''
  }, [mode])

  return (
    <>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <Hud />
      {keepWorld && (
        <div className="world" id={mode === 'world' ? 'main' : undefined} hidden={mode !== 'world'}>
          <WorldBoundary
            onError={() => {
              setMode('classic')
              pushToast({ title: 'Switched to classic view', body: 'The 3D scene could not start on this device.' })
            }}
          >
            <Suspense fallback={<div className="world-fallback" aria-hidden="true" />}>
              <World />
            </Suspense>
          </WorldBoundary>
          {mode === 'world' && <WorldIntro />}
          {mode === 'world' && <StationPanel />}
        </div>
      )}
      {mode === 'classic' && <ClassicView />}
      {shiraOpen && (
        <Suspense fallback={<div className="shira-loading">Waking SHIRA…</div>}>
          <ShiraExperience />
        </Suspense>
      )}
      <Toasts />
    </>
  )
}
