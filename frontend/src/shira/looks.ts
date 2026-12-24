/** Visual presets for SHIRA's head. Same geometry and animation; only materials and light change. */
export type LookId = 'crystal' | 'chrome' | 'hologram' | 'porcelain' | 'obsidian'

export interface Look {
  label: string
  /** body material */
  kind: 'glass' | 'metal' | 'holo' | 'porcelain' | 'obsidian'
  color: string
  smooth: boolean // smooth shading instead of facets
  edges: number // facet-line opacity (0 = hidden)
  edgeColor: string
  lattice: number // inner "thought" points opacity multiplier (0 = hidden)
  glow: string // mouth / core light colour
  lid: string
  iris: [string, string, string] // light, mid, dark
}

export const LOOKS: Record<LookId, Look> = {
  crystal: { label: 'Crystal', kind: 'glass', color: '#cfe6f2', smooth: false, edges: 1, edgeColor: '#cdeeff', lattice: 1, glow: '#a9dcf5', lid: '#9db7c6', iris: ['#8fd3f4', '#3b7fa6', '#10324a'] },
  chrome: { label: 'Chrome', kind: 'metal', color: '#dfe5ea', smooth: true, edges: 0, edgeColor: '#ffffff', lattice: 0, glow: '#7fd8ff', lid: '#c9d1d8', iris: ['#7fd8ff', '#1f7fb3', '#06263a'] },
  hologram: { label: 'Hologram', kind: 'holo', color: '#38d6ff', smooth: false, edges: 3.5, edgeColor: '#6fe6ff', lattice: 2.2, glow: '#38d6ff', lid: '#38d6ff', iris: ['#b8f4ff', '#38d6ff', '#063a4a'] },
  porcelain: { label: 'Porcelain', kind: 'porcelain', color: '#f1ebe3', smooth: true, edges: 0, edgeColor: '#ffffff', lattice: 0, glow: '#f2b878', lid: '#e6ddd2', iris: ['#c99a6b', '#7a4f2c', '#2a1a0e'] },
  obsidian: { label: 'Obsidian', kind: 'obsidian', color: '#16181c', smooth: false, edges: 2, edgeColor: '#e9a650', lattice: 1.4, glow: '#e9a650', lid: '#22252b', iris: ['#ffd08a', '#e9a650', '#3a2108'] },
}

export const LOOK_IDS = Object.keys(LOOKS) as LookId[]
