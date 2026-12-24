// Shape of the portfolio content. Mirrors backend/app/schemas/content.py.

export interface Profile {
  name: string
  headline: string
  tagline: string
  location: string
  summary: string
  availability: string
}

export interface About {
  paragraphs: string[]
  focus: string[]
}

export interface Experience {
  id: string
  role: string
  company: string
  period: string
  current: boolean
  summary: string
  highlights: string[]
  tech: string[]
}

export interface SkillGroup {
  id: string
  category: string
  items: string[]
}

export type ProjectStatus = 'complete' | 'in-progress' | 'details-pending'

export interface Project {
  id: string
  title: string
  tagline: string
  description: string
  highlights: string[]
  tech: string[]
  status: ProjectStatus
  period: string
  links: { github: string; live: string }
}

export interface Education {
  id: string
  degree: string
  institution: string
  location: string
  period: string
  score: string
  details: string[]
}

export interface Certification {
  id: string
  title: string
  issuer: string
  period: string
  url: string
}

export interface Contact {
  email: string
  phone: string
  linkedin: string
  github: string
  location: string
  note: string
}

export interface Resume {
  fileName: string
  staticPath: string
  updated: string
}

export interface ShiraConfig {
  greeting: string
  suggestedQuestions: string[]
  knowledgeNotes: string[]
}

export interface PortfolioContent {
  profile: Profile
  about: About
  experience: Experience[]
  skills: SkillGroup[]
  projects: Project[]
  education: Education[]
  certifications: Certification[]
  contact: Contact
  resume: Resume
  shira: ShiraConfig
}

export type SectionKey = keyof PortfolioContent
