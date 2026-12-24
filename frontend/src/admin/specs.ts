import type { SectionKey } from '../data/types'

/* Declarative form specs: one generic editor renders every content section from these. */

export type Field =
  | { key: string; label: string; type: 'text'; placeholder?: string; hint?: string }
  | { key: string; label: string; type: 'textarea'; rows?: number; hint?: string }
  | { key: string; label: string; type: 'list'; hint?: string; long?: boolean }
  | { key: string; label: string; type: 'bool'; hint?: string }
  | { key: string; label: string; type: 'select'; options: { value: string; label: string }[] }
  | { key: string; label: string; type: 'object'; fields: Field[] }

export type SectionSpec =
  | { kind: 'object'; key: SectionKey; title: string; intro: string; fields: Field[] }
  | {
      kind: 'array'
      key: SectionKey
      title: string
      intro: string
      itemLabel: string
      titleKey: string
      fields: Field[]
      blank: () => Record<string, unknown>
    }

const id = { key: 'id', label: 'ID (lowercase, dashes)', type: 'text', hint: 'Used internally. Letters, numbers and dashes only.' } as const

export const SPECS: SectionSpec[] = [
  {
    kind: 'object',
    key: 'profile',
    title: 'Profile',
    intro: 'Your name, headline and the summary shown on the landing view.',
    fields: [
      { key: 'name', label: 'Name', type: 'text' },
      { key: 'headline', label: 'Headline', type: 'text' },
      { key: 'tagline', label: 'Tagline', type: 'textarea', rows: 2 },
      { key: 'location', label: 'Location', type: 'text' },
      { key: 'summary', label: 'Summary', type: 'textarea', rows: 5 },
      { key: 'availability', label: 'Availability', type: 'text' },
    ],
  },
  {
    kind: 'object',
    key: 'about',
    title: 'About',
    intro: 'The introduction opened from the workstation.',
    fields: [
      { key: 'paragraphs', label: 'Paragraphs', type: 'list', long: true },
      { key: 'focus', label: 'Current focus', type: 'list' },
    ],
  },
  {
    kind: 'array',
    key: 'experience',
    title: 'Experience',
    intro: 'Roles shown in the server rack. Describe responsibilities accurately — SHIRA repeats them.',
    itemLabel: 'role',
    titleKey: 'role',
    fields: [
      id,
      { key: 'role', label: 'Role', type: 'text' },
      { key: 'company', label: 'Company', type: 'text' },
      { key: 'period', label: 'Period', type: 'text', placeholder: 'Sep 2026 – Present' },
      { key: 'current', label: 'Current role', type: 'bool' },
      { key: 'summary', label: 'Summary', type: 'textarea', rows: 3 },
      { key: 'highlights', label: 'Highlights', type: 'list', long: true },
      { key: 'tech', label: 'Technologies', type: 'list' },
    ],
    blank: () => ({ id: `role-${Date.now().toString(36)}`, role: '', company: '', period: '', current: false, summary: '', highlights: [], tech: [] }),
  },
  {
    kind: 'array',
    key: 'skills',
    title: 'Skills',
    intro: 'Skill groups shown in the constellation.',
    itemLabel: 'group',
    titleKey: 'category',
    fields: [id, { key: 'category', label: 'Category', type: 'text' }, { key: 'items', label: 'Skills', type: 'list' }],
    blank: () => ({ id: `group-${Date.now().toString(36)}`, category: '', items: [] }),
  },
  {
    kind: 'array',
    key: 'projects',
    title: 'Projects',
    intro: 'Each project becomes a portal. Don’t add statistics you can’t back up.',
    itemLabel: 'project',
    titleKey: 'title',
    fields: [
      id,
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'tagline', label: 'Tagline', type: 'text' },
      { key: 'description', label: 'Description', type: 'textarea', rows: 4 },
      {
        key: 'status',
        label: 'Status',
        type: 'select',
        options: [
          { value: 'complete', label: 'Complete' },
          { value: 'in-progress', label: 'In progress' },
          { value: 'details-pending', label: 'Details coming soon' },
        ],
      },
      { key: 'period', label: 'Period', type: 'text' },
      { key: 'highlights', label: 'Highlights', type: 'list', long: true },
      { key: 'tech', label: 'Technologies', type: 'list' },
      {
        key: 'links',
        label: 'Links',
        type: 'object',
        fields: [
          { key: 'github', label: 'Source code URL', type: 'text', placeholder: 'https://github.com/…' },
          { key: 'live', label: 'Live URL', type: 'text', placeholder: 'https://…' },
        ],
      },
    ],
    blank: () => ({
      id: `project-${Date.now().toString(36)}`,
      title: '',
      tagline: '',
      description: '',
      highlights: [],
      tech: [],
      status: 'details-pending',
      period: '',
      links: { github: '', live: '' },
    }),
  },
  {
    kind: 'array',
    key: 'education',
    title: 'Education',
    intro: 'The first entry is featured in the archive.',
    itemLabel: 'entry',
    titleKey: 'degree',
    fields: [
      id,
      { key: 'degree', label: 'Degree', type: 'text' },
      { key: 'institution', label: 'Institution', type: 'text' },
      { key: 'location', label: 'Location', type: 'text' },
      { key: 'period', label: 'Period', type: 'text' },
      { key: 'score', label: 'Score', type: 'text' },
      { key: 'details', label: 'Details', type: 'list' },
    ],
    blank: () => ({ id: `edu-${Date.now().toString(36)}`, degree: '', institution: '', location: '', period: '', score: '', details: [] }),
  },
  {
    kind: 'array',
    key: 'certifications',
    title: 'Certifications',
    intro: 'Plaques on the certification wall.',
    itemLabel: 'certification',
    titleKey: 'title',
    fields: [
      id,
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'issuer', label: 'Issuer', type: 'text' },
      { key: 'period', label: 'Period', type: 'text' },
      { key: 'url', label: 'Credential URL', type: 'text', placeholder: 'https://…' },
    ],
    blank: () => ({ id: `cert-${Date.now().toString(36)}`, title: '', issuer: '', period: '', url: '' }),
  },
  {
    kind: 'object',
    key: 'contact',
    title: 'Contact',
    intro: 'Shown publicly. Leave phone empty to keep it private.',
    fields: [
      { key: 'email', label: 'Email', type: 'text' },
      { key: 'phone', label: 'Phone (optional, public)', type: 'text' },
      { key: 'linkedin', label: 'LinkedIn URL', type: 'text' },
      { key: 'github', label: 'GitHub URL', type: 'text' },
      { key: 'location', label: 'Location', type: 'text' },
      { key: 'note', label: 'Note', type: 'text' },
    ],
  },
  {
    kind: 'object',
    key: 'resume',
    title: 'Resume details',
    intro: 'Labels for the resume download. Upload the PDF itself in the Resume file tab.',
    fields: [
      { key: 'fileName', label: 'Download file name', type: 'text' },
      { key: 'staticPath', label: 'Fallback static path', type: 'text', hint: 'Used when no PDF has been uploaded.' },
      { key: 'updated', label: 'Last updated label', type: 'text' },
    ],
  },
  {
    kind: 'object',
    key: 'shira',
    title: 'SHIRA',
    intro: 'Greeting, suggested questions and short extra facts SHIRA may use. Longer documents go in Knowledge base.',
    fields: [
      { key: 'greeting', label: 'Greeting', type: 'textarea', rows: 2 },
      { key: 'suggestedQuestions', label: 'Suggested questions', type: 'list' },
      { key: 'knowledgeNotes', label: 'Extra verified facts', type: 'list', long: true, hint: 'One fact per line item. Only write things that are true.' },
    ],
  },
]
