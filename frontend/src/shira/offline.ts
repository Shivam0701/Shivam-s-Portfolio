import hinglish from '@shared/hinglish.json'
import type { PortfolioContent } from '../data/types'
import type { ReplyLanguage } from './chat'

/**
 * Offline mode: when the backend is unreachable (e.g. a static-only deployment),
 * SHIRA answers by quoting the most relevant verified facts. No generation, no guessing.
 */

export interface Chunk {
  id: string
  title: string
  text: string
}

export function buildChunks(c: PortfolioContent): Chunk[] {
  const chunks: Chunk[] = []
  chunks.push({ id: 'profile', title: 'Profile', text: `${c.profile.name} is based in ${c.profile.location}. ${c.profile.summary} ${c.profile.availability}` })
  chunks.push({ id: 'about', title: 'About', text: c.about.paragraphs.join(' ') + ' Current focus: ' + c.about.focus.join(', ') + '.' })
  c.experience.forEach((e) =>
    chunks.push({
      id: `exp-${e.id}`,
      title: `${e.role} at ${e.company}`,
      text: `${e.role} at ${e.company} (${e.period}). ${e.summary} ${e.highlights.join(' ')} Technologies: ${e.tech.join(', ')}.`,
    }),
  )
  c.skills.forEach((g) => chunks.push({ id: `skills-${g.id}`, title: `Skills: ${g.category}`, text: `${g.category} skills: ${g.items.join(', ')}.` }))
  c.projects.forEach((p) =>
    chunks.push({
      id: `proj-${p.id}`,
      title: `Project: ${p.title}`,
      text: `Project ${p.title}: ${p.tagline} ${p.description} ${p.highlights.join(' ')}${p.tech.length ? ' Built with ' + p.tech.join(', ') + '.' : ''}`,
    }),
  )
  c.education.forEach((e) =>
    chunks.push({ id: `edu-${e.id}`, title: `Education: ${e.degree}`, text: `${e.degree} at ${e.institution}, ${e.location} (${e.period}).${e.score ? ` Score: ${e.score}.` : ''}${e.details.length ? ' ' + e.details.join(' ') : ''}` }),
  )
  chunks.push({
    id: 'certs',
    title: 'Certifications',
    text: 'Certifications: ' + c.certifications.map((x) => `${x.title} (${x.issuer}${x.period ? ', ' + x.period : ''})`).join('; ') + '.',
  })
  chunks.push({
    id: 'contact',
    title: 'Contact',
    text: `Contact Shivam by email at ${c.contact.email}, on LinkedIn (${c.contact.linkedin}) or GitHub (${c.contact.github}).`,
  })
  c.shira.knowledgeNotes.forEach((n, i) => chunks.push({ id: `note-${i}`, title: 'Note', text: n }))
  return chunks
}

const STOP = new Set('a an the is are was were be been of to in on for and or with what which who whom how does do did has have his her he she it its about tell me can you your shivam shivam\'s raj please give list any some there that this'.split(' '))

const SYNONYMS: Record<string, string[]> = {
  study: ['education', 'degree', 'university', 'cgpa'],
  studied: ['education', 'degree', 'university'],
  college: ['university', 'education'],
  job: ['experience', 'role', 'administrator'],
  work: ['experience', 'role', 'administrator'],
  working: ['experience', 'role'],
  company: ['experience', 'company'],
  certificate: ['certifications'],
  certified: ['certifications'],
  certificates: ['certifications'],
  ha: ['availability', 'always', 'log', 'shipping'],
  hadr: ['availability', 'always', 'log', 'shipping'],
  email: ['contact'],
  reach: ['contact', 'email', 'linkedin'],
  grade: ['cgpa', 'score'],
  marks: ['cgpa', 'score'],
}

const HI_SYNONYMS = hinglish.synonyms as Record<string, string[]>
const HI_MARKERS = new Set(hinglish.markers.filter((m) => !hinglish.ambiguous.includes(m)))

/** Same rule as the backend (app/ai/language.py). */
export function isHinglish(text: string) {
  if (/[\u0900-\u097F]/.test(text)) return true
  const words = text.toLowerCase().match(/[a-z]+/g) ?? []
  const hits = new Set(words.filter((w) => HI_MARKERS.has(w)))
  return hits.size >= 2 || (hits.size === 1 && words.length <= 4)
}

function tokens(s: string) {
  const base = s
    .toLowerCase()
    .replace(/[^a-z0-9+#.\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOP.has(t))
  return base.flatMap((t) => [t, ...(SYNONYMS[t] ?? []), ...(HI_SYNONYMS[t] ?? [])]).map(stem)
}

const SUFFIXES = ['ational', 'ations', 'ation', 'ments', 'ment', 'ings', 'ing', 'ities', 'ity', 'ness', 'ical', 'ally', 'ies', 'ied', 'ers', 'er', 'ed', 'es', 'al', 'ly', 's']

/** Same tiny suffix stripper as the backend: educational/education → educ. */
function stem(t: string) {
  const suf = SUFFIXES.find((x) => t.endsWith(x) && t.length - x.length >= 4)
  return suf ? t.slice(0, -suf.length) : t
}

function editDistance(a: string, b: string) {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) cur.push(Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)))
    prev = cur
  }
  return prev[b.length]
}

/** Shivam's name, or a likely misspelling of it ("shovam"). Same rule as the backend. */
function isName(w: string) {
  return hinglish.person_names.some(
    (n) => w === n || (n.length >= 5 && w[0] === n[0] && Math.abs(w.length - n.length) <= 2 && editDistance(w, n) <= 2),
  )
}

const OVERVIEW = new Set(hinglish.overview_words)
const REFS = new Set(hinglish.person_refs)

/** A general question about Shivam: "who is shivam", "tell me about him", "shivam kaun hai". */
export function isOverview(question: string) {
  const words = question.toLowerCase().match(/[a-z]+/g) ?? []
  return words.length > 0 && words.every((w) => OVERVIEW.has(w) || isName(w)) && words.some((w) => isName(w) || REFS.has(w))
}

type Section = 'profile' | 'about' | 'exp' | 'skills' | 'project' | 'edu' | 'certs' | 'contact' | 'other'

function sectionOf(c: Chunk): Section {
  const head = c.id.split('-')[0]
  const map: Record<string, Section> = { profile: 'profile', about: 'about', exp: 'exp', skills: 'skills', proj: 'project', edu: 'edu', certs: 'certs', contact: 'contact' }
  return map[head] ?? 'other'
}

const TOPICS = hinglish.topics.map((t) => ({ re: new RegExp(t.pattern), sections: t.sections as Section[] }))
const PRONOUNS = new Set(hinglish.person_pronouns)

function topicsOf(question: string) {
  const q = question.toLowerCase()
  return new Set(TOPICS.filter((t) => t.re.test(q)).flatMap((t) => t.sections))
}

function mentionsPerson(question: string) {
  return (question.toLowerCase().match(/[a-z]+/g) ?? []).some((w) => isName(w) || PRONOUNS.has(w))
}

/** The specific name in a chunk title: "Project: Talkive — AI Emotional Companion" → "talkive". */
function namedIn(c: Chunk) {
  const name = (c.title.includes(':') ? c.title.split(':')[1] : '').trim().split(/\s[—–-]\s|\s\(|,/)[0].trim().toLowerCase()
  return name.length >= 4 ? name : ''
}

function bm25(question: string, chunks: Chunk[]) {
  const q = tokens(question)
  const docs = chunks.map((c) => tokens(c.title + ' ' + c.text))
  const N = docs.length
  const df = new Map<string, number>()
  docs.forEach((d) => new Set(d).forEach((t) => df.set(t, (df.get(t) ?? 0) + 1)))
  const avg = docs.reduce((n, d) => n + d.length, 0) / N
  const asked = question.toLowerCase()
  return docs.map((d, i) => {
    let score = 0
    for (const t of new Set(q)) {
      const tf = d.filter((x) => x === t || (t.length > 4 && x.startsWith(t))).length
      if (!tf) continue
      const idf = Math.log(1 + (N - (df.get(t) ?? 0) + 0.5) / ((df.get(t) ?? 0) + 0.5))
      score += idf * ((tf * 2.2) / (tf + 1.2 * (0.25 + 0.75 * (d.length / avg))))
    }
    const name = namedIn(chunks[i])
    if (name && asked.includes(name)) score += 10
    return score
  })
}

/** Same steps as the backend's retrieve(): overview → topic → keyword match → profile-only → nothing. */
export function retrieve(question: string, chunks: Chunk[], k = 2): { hits: { chunk: Chunk; score: number }[]; kind: 'overview' | 'topic' | 'match' | 'person' | 'none' } {
  const pick = (ids: string[]) => ids.map((id) => chunks.find((c) => c.id === id)).filter((c): c is Chunk => !!c)
  const overview = () => [...pick(['profile', 'about']), ...chunks.filter((c) => c.id.startsWith('exp-')).slice(0, 1)]
  if (isOverview(question)) return { hits: overview().map((chunk) => ({ chunk, score: 1 })), kind: 'overview' }

  const scores = bm25(question, chunks)
  const order = chunks.map((_, i) => i).sort((a, b) => scores[b] - scores[a])
  const wanted = topicsOf(question)
  if (wanted.size) {
    const named = order.filter((i) => scores[i] >= 10)
    // Near-equal scores keep the content order (newest role / degree first).
    const r = (i: number) => Math.round(scores[i] * 2) / 2
    const inTopic = chunks.map((_, i) => i).filter((i) => wanted.has(sectionOf(chunks[i]))).sort((a, b) => r(b) - r(a) || a - b)
    const best = [...new Set([...named, ...inTopic])].slice(0, k)
    if (best.length) return { hits: best.map((i) => ({ chunk: chunks[i], score: scores[i] })), kind: 'topic' }
  }
  const floor = mentionsPerson(question) ? 0.9 : 2.5
  const matched = order.filter((i) => scores[i] > floor).slice(0, k)
  if (matched.length) return { hits: matched.map((i) => ({ chunk: chunks[i], score: scores[i] })), kind: 'match' }
  if (mentionsPerson(question)) return { hits: [], kind: 'person' }
  return { hits: [], kind: 'none' }
}

const NO_INFO = "I don't have verified information about that. You're welcome to contact Shivam directly."
const REFUSAL =
  "I can only answer questions about Shivam's background — his experience, skills, projects, education and certifications. I don't have verified information on that, so I'd rather not guess."

export function offlineAnswer(question: string, content: PortfolioContent, language: ReplyLanguage = 'auto') {
  const hi = language === 'hinglish' || (language === 'auto' && isHinglish(question))
  const { hits, kind } = retrieve(question, buildChunks(content))
  if (!hits.length) {
    const text = kind === 'person' ? (hi ? hinglish.replies.noinfo : NO_INFO) : hi ? hinglish.replies.refusal : REFUSAL
    return { text, sources: [] as string[] }
  }
  const body = hits.map((h) => h.chunk.text).join('\n\n')
  const intro = hi ? hinglish.replies.fallback : "My language model isn't reachable right now, so here is exactly what Shivam's verified profile says:"
  return { text: `${intro}\n\n${body}`, sources: hits.map((h) => h.chunk.title) }
}
