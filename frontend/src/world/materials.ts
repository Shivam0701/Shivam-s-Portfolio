import * as THREE from 'three'

/** Shared materials — created once, reused by every station to keep draw state small. */
export const COLORS = {
  ink: new THREE.Color('#07080a'),
  graphite: new THREE.Color('#1b1e23'),
  steel: new THREE.Color('#3a3f47'),
  paper: new THREE.Color('#ece7dc'),
  amber: new THREE.Color('#e9a650'),
  glacier: new THREE.Color('#a9dcf5'),
  ok: new THREE.Color('#8fcf9a'),
  alert: new THREE.Color('#e0614f'),
}

export const mat = {
  graphite: new THREE.MeshStandardMaterial({ color: '#16181c', metalness: 0.55, roughness: 0.42 }),
  graphiteMatte: new THREE.MeshStandardMaterial({ color: '#121417', metalness: 0.2, roughness: 0.78 }),
  steel: new THREE.MeshStandardMaterial({ color: '#4a4f57', metalness: 0.9, roughness: 0.28 }),
  brushed: new THREE.MeshStandardMaterial({ color: '#8b8d90', metalness: 0.95, roughness: 0.34 }),
  bone: new THREE.MeshStandardMaterial({ color: '#d9d2c4', metalness: 0.05, roughness: 0.62 }),
  amber: new THREE.MeshStandardMaterial({
    color: '#e9a650',
    emissive: '#e9a650',
    emissiveIntensity: 1.4,
    toneMapped: false,
  }),
  amberDim: new THREE.MeshStandardMaterial({
    color: '#3b2a15',
    emissive: '#e9a650',
    emissiveIntensity: 0.35,
  }),
  glass: new THREE.MeshPhysicalMaterial({
    color: '#a7b4c2',
    metalness: 0,
    roughness: 0.06,
    transparent: true,
    opacity: 0.1,
    envMapIntensity: 0.35,
    side: THREE.DoubleSide,
    depthWrite: false,
  }),
  black: new THREE.MeshStandardMaterial({ color: '#050506', metalness: 0.3, roughness: 0.5 }),
}

/** Draw onto an offscreen canvas and use it as a texture. */
export function makeCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  draw(ctx, width, height)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  const redraw = () => {
    ctx.clearRect(0, 0, width, height)
    draw(ctx, width, height)
    texture.needsUpdate = true
  }
  // Web fonts may arrive after the first draw.
  if (typeof document !== 'undefined' && document.fonts) {
    document.fonts.ready.then(redraw).catch(() => {})
  }
  return { texture, canvas, ctx, redraw }
}

export const FONT_MONO = '"IBM Plex Mono", Consolas, monospace'
export const FONT_DISPLAY = '"Instrument Serif", Georgia, serif'
export const FONT_BODY = '"Inter Tight Variable", "Inter Tight", system-ui, sans-serif'
