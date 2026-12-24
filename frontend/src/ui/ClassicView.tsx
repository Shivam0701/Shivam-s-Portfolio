import { STATIONS, useAppStore } from '../store/useAppStore'
import { ProjectsSection } from './sections/Sections'
import { SECTION_BODY, SECTION_TITLE } from './StationPanel'

/**
 * Conventional, fully accessible long-form page. Used when the visitor prefers it,
 * when WebGL is unavailable, and as the content the 3D world is built on.
 */
export function ClassicView() {
  const profile = useAppStore((s) => s.content.profile)
  const webgl = useAppStore((s) => s.webgl)
  const setMode = useAppStore((s) => s.setMode)
  const setShiraOpen = useAppStore((s) => s.setShiraOpen)

  return (
    <main id="main" className="classic">
      <section className="classic-hero">
        <p className="eyebrow">{profile.location}</p>
        <h1 className="display classic-hero__name">{profile.name}</h1>
        <p className="classic-hero__headline">{profile.headline}</p>
        <p className="classic-hero__summary">{profile.summary}</p>
        <div className="row">
          <button type="button" className="btn btn--solid" onClick={() => setShiraOpen(true)}>
            Ask SHIRA about me
          </button>
          {webgl ? (
            <button type="button" className="btn" onClick={() => setMode('world')}>
              Enter the 3D experience
            </button>
          ) : (
            <span className="muted small">The 3D experience needs WebGL, which isn’t available in this browser.</span>
          )}
        </div>
      </section>

      {STATIONS.map((s) => (
        <section key={s.id} id={`sec-${s.id}`} className="classic-sec" aria-labelledby={`h-${s.id}`}>
          <div className="classic-sec__label">
            <span className="mono amber">{s.index}</span>
            <span className="eyebrow">{s.label}</span>
          </div>
          <div className="classic-sec__body">
            <h2 id={`h-${s.id}`} className="display classic-sec__title">
              {SECTION_TITLE[s.id]}
            </h2>
            {s.id === 'projects' ? <ProjectsSection listAll /> : SECTION_BODY[s.id]()}
          </div>
        </section>
      ))}

      <footer className="classic-foot">
        <span className="muted">© {new Date().getFullYear()} {profile.name}</span>
        <span className="muted mono small">
          Made by{' '}
          <a href="https://shiraai.in" target="_blank" rel="noopener">
            SHIRA AI
          </a>
        </span>
      </footer>
    </main>
  )
}
