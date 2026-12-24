export function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas')
    return !!(canvas.getContext('webgl2') || canvas.getContext('webgl'))
  } catch {
    return false
  }
}

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

export const isCoarsePointer = () =>
  typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches

/** Rough guess at a weak device so we start in low-graphics mode. */
export function suggestLowQuality(): boolean {
  const nav = navigator as Navigator & { deviceMemory?: number }
  const lowMem = (nav.deviceMemory ?? 8) <= 4
  const fewCores = (navigator.hardwareConcurrency ?? 8) <= 4
  const smallScreen = window.innerWidth < 720
  return lowMem || fewCores || (smallScreen && isCoarsePointer())
}
