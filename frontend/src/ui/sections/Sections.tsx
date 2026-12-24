import { useAppStore } from '../../store/useAppStore'
import { resumeHref } from '../../lib/api'
import type { Project, ProjectStatus } from '../../data/types'

/* Content sections — shared by the 3D station panels and the classic (non-3D) view. */

export function AboutSection() {
  const { profile, about } = useAppStore((s) => s.content)
  return (
    <div className="sec sec-about">
      <p className="sec-lede display">{profile.tagline}</p>
      <div className="sec-prose">
        {about.paragraphs.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </div>
      <div className="sec-block">
        <h3 className="eyebrow">Current focus</h3>
        <ul className="focus-list">
          {about.focus.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      </div>
      <dl className="facts">
        <div>
          <dt className="eyebrow">Based in</dt>
          <dd>{profile.location}</dd>
        </div>
        <div>
          <dt className="eyebrow">Status</dt>
          <dd>{profile.availability}</dd>
        </div>
      </dl>
    </div>
  )
}

export function ExperienceSection() {
  const experience = useAppStore((s) => s.content.experience)
  return (
    <ol className="sec timeline">
      {experience.map((e) => (
        <li key={e.id} className="timeline__item">
          <div className="timeline__meta">
            <span className="mono">{e.period}</span>
            {e.current && <span className="chip chip--live">Current</span>}
          </div>
          <h3 className="timeline__role display">{e.role}</h3>
          <p className="timeline__company">{e.company}</p>
          <p className="timeline__summary">{e.summary}</p>
          <ul className="ticks">
            {e.highlights.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
          <div className="chips">
            {e.tech.map((t) => (
              <span key={t} className="chip">
                {t}
              </span>
            ))}
          </div>
        </li>
      ))}
    </ol>
  )
}

export function SkillsSection() {
  const skills = useAppStore((s) => s.content.skills)
  return (
    <div className="sec skill-grid">
      {skills.map((g) => (
        <section key={g.id} className="skill-group">
          <h3 className="eyebrow">{g.category}</h3>
          <ul>
            {g.items.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

const STATUS_LABEL: Record<ProjectStatus, string> = {
  complete: 'Complete',
  'in-progress': 'In progress',
  'details-pending': 'Details coming soon',
}

function ProjectDetail({ p }: { p: Project }) {
  return (
    <article className="project-detail">
      <div className="project-detail__meta">
        <span className={`chip chip--${p.status}`}>{STATUS_LABEL[p.status]}</span>
        {p.period && <span className="mono muted">{p.period}</span>}
      </div>
      <h3 className="display project-detail__title">{p.title}</h3>
      <p className="project-detail__tagline">{p.tagline}</p>
      <p>{p.description}</p>
      {p.highlights.length > 0 && (
        <ul className="ticks">
          {p.highlights.map((h) => (
            <li key={h}>{h}</li>
          ))}
        </ul>
      )}
      {p.tech.length > 0 && (
        <div className="chips">
          {p.tech.map((t) => (
            <span key={t} className="chip">
              {t}
            </span>
          ))}
        </div>
      )}
      {(p.links.github || p.links.live) && (
        <div className="row">
          {p.links.github && (
            <a className="btn" href={p.links.github} target="_blank" rel="noreferrer">
              Source code ↗
            </a>
          )}
          {p.links.live && (
            <a className="btn btn--solid" href={p.links.live} target="_blank" rel="noreferrer">
              Live project ↗
            </a>
          )}
        </div>
      )}
    </article>
  )
}

/** In panel mode a single project is focused; in classic mode every project is listed. */
export function ProjectsSection({ listAll = false }: { listAll?: boolean }) {
  const projects = useAppStore((s) => s.content.projects)
  const projectId = useAppStore((s) => s.projectId)
  const setProject = useAppStore((s) => s.setProject)

  if (listAll) {
    return (
      <div className="sec project-list">
        {projects.map((p, i) => (
          <div key={p.id} className="project-list__item">
            <span className="project-list__index mono">{String(i + 1).padStart(2, '0')}</span>
            <ProjectDetail p={p} />
          </div>
        ))}
      </div>
    )
  }

  const current = projects.find((p) => p.id === projectId) ?? projects[0]
  return (
    <div className="sec">
      <div className="project-tabs" role="tablist" aria-label="Projects">
        {projects.map((p, i) => (
          <button
            key={p.id}
            role="tab"
            aria-selected={current?.id === p.id}
            className="project-tab"
            onClick={() => setProject(p.id)}
          >
            <span className="mono">{String(i + 1).padStart(2, '0')}</span> {p.title}
          </button>
        ))}
      </div>
      {current && <ProjectDetail key={current.id} p={current} />}
    </div>
  )
}

export function EducationSection() {
  const education = useAppStore((s) => s.content.education)
  const [main, ...rest] = education
  return (
    <div className="sec">
      {main && (
        <div className="edu-main">
          <p className="eyebrow">{main.period}</p>
          <h3 className="display edu-main__degree">{main.degree}</h3>
          <p className="edu-main__inst">
            {main.institution} · {main.location}
          </p>
          <div className="edu-score">
            <span className="mono">{main.score}</span>
          </div>
          {main.details.length > 0 && (
            <ul className="ticks">
              {main.details.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      {rest.length > 0 && (
        <ul className="edu-rest">
          {rest.map((e) => (
            <li key={e.id}>
              <span className="edu-rest__deg">{e.degree}</span>
              <span className="muted">
                {e.institution}, {e.location}
              </span>
              <span className="mono muted">
                {e.period} · {e.score}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function CertificationsSection() {
  const certs = useAppStore((s) => s.content.certifications)
  return (
    <ul className="sec cert-list">
      {certs.map((c) => (
        <li key={c.id} className="cert">
          <span className="cert__issuer eyebrow">{c.issuer}</span>
          <span className="cert__title">
            {c.url ? (
              <a href={c.url} target="_blank" rel="noreferrer">
                {c.title} ↗
              </a>
            ) : (
              c.title
            )}
          </span>
          {c.period && <span className="cert__period mono muted">{c.period}</span>}
        </li>
      ))}
    </ul>
  )
}

export function ResumeSection() {
  const content = useAppStore((s) => s.content)
  const caps = useAppStore((s) => s.capabilities)
  const fromApi = !!caps?.resume
  const href = resumeHref(content, caps)
  return (
    <div className="sec resume">
      <p className="sec-lede display">A one-page summary of experience, skills, projects and education.</p>
      <div className="resume__card">
        <div>
          <p className="mono">{content.resume.fileName}</p>
          <p className="muted">PDF · updated {content.resume.updated}</p>
        </div>
        <div className="row">
          <a className="btn" href={href} target="_blank" rel="noreferrer">
            View
          </a>
          <a className="btn btn--solid" href={fromApi ? `${href}?download=1` : href} download={content.resume.fileName}>
            Download ↓
          </a>
        </div>
      </div>
    </div>
  )
}

export function ContactSection() {
  const c = useAppStore((s) => s.content.contact)
  const links = [
    c.email && { label: 'Email', value: c.email, href: `mailto:${c.email}` },
    c.linkedin && { label: 'LinkedIn', value: c.linkedin.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''), href: c.linkedin },
    c.github && { label: 'GitHub', value: c.github.replace(/^https?:\/\/(www\.)?/, ''), href: c.github },
    c.phone && { label: 'Phone', value: c.phone, href: `tel:${c.phone.replace(/\s/g, '')}` },
  ].filter(Boolean) as { label: string; value: string; href: string }[]

  return (
    <div className="sec contact">
      <p className="sec-lede display">{c.note}</p>
      <ul className="contact-list">
        {links.map((l) => (
          <li key={l.label}>
            <span className="eyebrow">{l.label}</span>
            <a href={l.href} target={l.href.startsWith('http') ? '_blank' : undefined} rel="noreferrer">
              {l.value}
            </a>
          </li>
        ))}
        <li>
          <span className="eyebrow">Location</span>
          <span>{c.location}</span>
        </li>
      </ul>
    </div>
  )
}
