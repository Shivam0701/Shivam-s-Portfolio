import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, type ReactNode } from 'react'
import { STATIONS, useAppStore, type StationId } from '../store/useAppStore'
import {
  AboutSection,
  CertificationsSection,
  ContactSection,
  EducationSection,
  ExperienceSection,
  ProjectsSection,
  ResumeSection,
  SkillsSection,
} from './sections/Sections'

export const SECTION_BODY: Record<StationId, () => ReactNode> = {
  about: () => <AboutSection />,
  experience: () => <ExperienceSection />,
  skills: () => <SkillsSection />,
  projects: () => <ProjectsSection />,
  education: () => <EducationSection />,
  certifications: () => <CertificationsSection />,
  resume: () => <ResumeSection />,
  contact: () => <ContactSection />,
}

export const SECTION_TITLE: Record<StationId, string> = {
  about: 'Hello, I’m Shivam.',
  experience: 'Experience',
  skills: 'Skills',
  projects: 'Projects',
  education: 'Education',
  certifications: 'Certifications',
  resume: 'Resume',
  contact: 'Get in touch',
}

/** The content panel that slides in once the camera arrives at a station. */
export function StationPanel() {
  const station = useAppStore((s) => s.station)
  const closeStation = useAppStore((s) => s.closeStation)
  const openStation = useAppStore((s) => s.openStation)
  const reducedMotion = useAppStore((s) => s.reducedMotion)
  const closeBtn = useRef<HTMLButtonElement>(null)

  const idx = station ? STATIONS.findIndex((s) => s.id === station) : -1
  const meta = idx >= 0 ? STATIONS[idx] : null
  const prev = idx >= 0 ? STATIONS[(idx - 1 + STATIONS.length) % STATIONS.length] : null
  const next = idx >= 0 ? STATIONS[(idx + 1) % STATIONS.length] : null

  useEffect(() => {
    if (station) closeBtn.current?.focus({ preventScroll: true })
  }, [station])

  return (
    <AnimatePresence mode="wait">
      {station && meta && (
        <motion.aside
          key={station}
          className="panel"
          role="dialog"
          aria-modal="false"
          aria-labelledby="panel-title"
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 40, filter: 'blur(6px)' }}
          animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 24, filter: 'blur(4px)' }}
          transition={{ duration: reducedMotion ? 0 : 0.55, delay: reducedMotion ? 0 : 0.45, ease: [0.16, 1, 0.3, 1] }}
        >
          <header className="panel__head">
            <div className="panel__crumb">
              <span className="mono amber">{meta.index}</span>
              <span className="eyebrow">{meta.hint}</span>
            </div>
            <button ref={closeBtn} type="button" className="icon-btn" onClick={closeStation} aria-label="Close panel and return to overview">
              <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
                <path d="M4 4l10 10M14 4L4 14" stroke="currentColor" strokeWidth="1.4" />
              </svg>
            </button>
          </header>
          <div className="panel__body scroll-y">
            <h2 id="panel-title" className="panel__title display">
              {SECTION_TITLE[station]}
            </h2>
            {SECTION_BODY[station]()}
          </div>
          <footer className="panel__foot">
            {prev && (
              <button type="button" className="panel__nav" onClick={() => openStation(prev.id)}>
                <span aria-hidden="true">←</span> {prev.label}
              </button>
            )}
            {next && (
              <button type="button" className="panel__nav panel__nav--next" onClick={() => openStation(next.id)}>
                {next.label} <span aria-hidden="true">→</span>
              </button>
            )}
          </footer>
        </motion.aside>
      )}
    </AnimatePresence>
  )
}
