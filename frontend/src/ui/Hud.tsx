import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { STATIONS, useAppStore } from '../store/useAppStore'

/** Top bar + navigation. Works the same in the 3D world and the classic view. */
export function Hud() {
  const profile = useAppStore((s) => s.content.profile)
  const mode = useAppStore((s) => s.mode)
  const setMode = useAppStore((s) => s.setMode)
  const webgl = useAppStore((s) => s.webgl)
  const quality = useAppStore((s) => s.quality)
  const setQuality = useAppStore((s) => s.setQuality)
  const station = useAppStore((s) => s.station)
  const hovered = useAppStore((s) => s.hovered)
  const openStation = useAppStore((s) => s.openStation)
  const closeStation = useAppStore((s) => s.closeStation)
  const setShiraOpen = useAppStore((s) => s.setShiraOpen)
  const [menuOpen, setMenuOpen] = useState(false)

  const go = (id: (typeof STATIONS)[number]['id']) => {
    setMenuOpen(false)
    if (mode === 'world') openStation(id)
    else document.getElementById(`sec-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen])

  const hoveredMeta = STATIONS.find((s) => s.id === hovered)

  return (
    <>
      <header className={`hud${mode === 'classic' ? ' hud--classic' : ''}`}>
        <button
          type="button"
          className="wordmark"
          onClick={() => (mode === 'world' ? closeStation() : window.scrollTo({ top: 0, behavior: 'smooth' }))}
          aria-label="Back to start"
        >
          <span className="wordmark__name display">{profile.name}</span>
          <span className="wordmark__role eyebrow">{profile.headline}</span>
        </button>

        <nav className="hud__nav" aria-label="Sections">
          {STATIONS.map((s) => (
            <button key={s.id} type="button" className={`hud__link${station === s.id ? ' is-active' : ''}`} onClick={() => go(s.id)}>
              {s.label}
            </button>
          ))}
        </nav>

        <div className="hud__tools">
          <button type="button" className="btn btn--shira" onClick={() => setShiraOpen(true)}>
            <span className="shira-dot" aria-hidden="true" /> SHIRA
          </button>
          {webgl && (
            <div className="seg" role="group" aria-label="View mode">
              <button type="button" aria-pressed={mode === 'world'} onClick={() => setMode('world')}>
                3D
              </button>
              <button type="button" aria-pressed={mode === 'classic'} onClick={() => setMode('classic')}>
                Classic
              </button>
            </div>
          )}
          {mode === 'world' && (
            <button
              type="button"
              className="icon-btn icon-btn--text"
              onClick={() => setQuality(quality === 'high' ? 'low' : 'high')}
              aria-label={`Graphics: ${quality}. Switch to ${quality === 'high' ? 'low' : 'high'}.`}
              title="Toggle graphics quality"
            >
              {quality === 'high' ? 'HI' : 'LO'}
            </button>
          )}
          <button type="button" className="icon-btn hud__menu" aria-expanded={menuOpen} aria-controls="mobile-menu" onClick={() => setMenuOpen((v) => !v)}>
            <span className="sr-only">Menu</span>
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
              <path d={menuOpen ? 'M5 5l10 10M15 5L5 15' : 'M3 7h14M3 13h14'} stroke="currentColor" strokeWidth="1.4" />
            </svg>
          </button>
        </div>
      </header>

      <AnimatePresence>
        {menuOpen && (
          <motion.nav
            id="mobile-menu"
            className="mobile-menu"
            aria-label="Sections"
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.3 }}
          >
            {STATIONS.map((s) => (
              <button key={s.id} type="button" onClick={() => go(s.id)}>
                <span className="mono amber">{s.index}</span>
                <span className="display">{s.label}</span>
              </button>
            ))}
            {webgl && (
              <button type="button" onClick={() => (setMode(mode === 'world' ? 'classic' : 'world'), setMenuOpen(false))}>
                <span className="mono amber">↺</span>
                <span className="display">{mode === 'world' ? 'Classic view' : '3D view'}</span>
              </button>
            )}
          </motion.nav>
        )}
      </AnimatePresence>

      {mode === 'world' && !station && (
        <div className="hud__hint" aria-live="polite">
          {hoveredMeta ? (
            <span>
              <span className="mono amber">{hoveredMeta.index}</span> {hoveredMeta.label} — {hoveredMeta.hint}
            </span>
          ) : (
            <span>Drag to look around · select an object to explore · or use the menu</span>
          )}
        </div>
      )}
    </>
  )
}
