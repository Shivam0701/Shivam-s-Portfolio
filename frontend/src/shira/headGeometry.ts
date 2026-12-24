import * as THREE from 'three'

/**
 * Procedural human head sculpted from an ellipsoid.
 * Coordinates: +y up, +z forward (face), units ≈ 1 = half head height.
 * Facial features are Gaussian bumps/dents applied to the front of the surface,
 * then the mesh is split into "head" and "jaw" so the jaw can hinge for speech.
 */

const g = (d: number, s: number) => Math.exp(-(d * d) / (2 * s * s))
const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

export const MOUTH_Y = -0.43
export const EYE = { x: 0.29, y: 0.1, r: 0.082 }

/** Shapes a point on the unit sphere into the head surface. */
function sculpt(v: THREE.Vector3) {
  let { x, y, z } = v
  // Base proportions
  x *= 0.74
  z *= 0.86
  // Cranium a little fuller at the back and top
  if (z < 0) z *= 1.06 + 0.04 * Math.max(0, y)
  // Jaw and chin taper
  const lower = smooth(0.0, -1.0, y)
  x *= 1 - 0.3 * Math.pow(lower, 1.25)
  z *= 1 - 0.12 * lower * (z < 0 ? 1.6 : 0.4)
  // Temples slightly narrower
  x *= 1 - 0.05 * g(y - 0.35, 0.18)

  const front = smooth(0.2, 0.75, v.z)
  if (front > 0) {
    const ax = Math.abs(x)
    let dz = 0
    // eye sockets
    dz -= 0.085 * g(Math.hypot(ax - EYE.x, y - EYE.y), 0.11)
    // brow ridge
    dz += 0.035 * g(y - 0.24, 0.055) * (1 - smooth(0.42, 0.58, ax))
    // nose: bridge rising to a tip, wider at the nostrils
    const noseW = 0.045 + 0.05 * smooth(0.12, -0.16, y)
    const noseProfile = 0.02 + 0.17 * smooth(0.22, -0.1, y) * (1 - smooth(-0.12, -0.24, y))
    dz += noseProfile * g(x, noseW) * smooth(0.3, 0.18, y)
    // cheekbones, and the soft hollow under them
    dz += 0.035 * g(Math.hypot(ax - 0.4, y + 0.06), 0.12)
    dz -= 0.022 * g(Math.hypot(ax - 0.37, y + 0.36), 0.11)
    // lips: upper and lower volumes with a groove between
    dz += 0.05 * g(x, 0.16) * g(y - (MOUTH_Y + 0.045), 0.04)
    dz += 0.045 * g(x, 0.14) * g(y - (MOUTH_Y - 0.05), 0.045)
    dz -= 0.03 * g(y - MOUTH_Y, 0.012) * g(x, 0.13)
    // philtrum
    dz += 0.01 * g(x, 0.03) * g(y - (MOUTH_Y + 0.12), 0.05)
    // chin
    dz += 0.06 * g(x, 0.16) * g(y + 0.8, 0.1)
    z += dz * front
  }
  // ears — subtle ridges at the sides
  const side = smooth(0.55, 0.7, Math.abs(x))
  if (side > 0) x += Math.sign(x) * 0.05 * g(y - 0.02, 0.11) * g(z + 0.05, 0.1) * side
  v.set(x, y, z)
}

/** Builds the head and jaw as separate flat-shaded (faceted) geometries. */
export function buildHead(widthSegments = 44, heightSegments = 34) {
  const sphere = new THREE.SphereGeometry(1, widthSegments, heightSegments)
  // Rotate so the sphere's seam sits at the back of the head.
  sphere.rotateY(-Math.PI / 2)
  const src = sphere.toNonIndexed()
  const pos = src.getAttribute('position') as THREE.BufferAttribute
  const v = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    sculpt(v)
    pos.setXYZ(i, v.x, v.y, v.z)
  }

  const head: number[] = []
  const jaw: number[] = []
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i)
    b.fromBufferAttribute(pos, i + 1)
    c.fromBufferAttribute(pos, i + 2)
    const cy = (a.y + b.y + c.y) / 3
    const cz = (a.z + b.z + c.z) / 3
    // Jaw line: at mouth height in front, sweeping up toward the ear, ending before the back.
    const jawLine = MOUTH_Y + 0.27 * smooth(0.45, -0.15, cz)
    const isJaw = cz > -0.12 && cy < jawLine && cy > -1.01
    const target = isJaw ? jaw : head
    target.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
  }
  const toGeo = (arr: number[]) => {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3))
    geo.computeVertexNormals()
    return geo
  }
  sphere.dispose()
  src.dispose()
  return { head: toGeo(head), jaw: toGeo(jaw) }
}

/** Surface depth of the face at (x, y), used to seat the eyes in their sockets. */
export function surfaceZ(x: number, y: number) {
  // Invert the base ellipsoid then apply the same sculpting.
  const ux = x / 0.74
  const uz = Math.sqrt(Math.max(0, 1 - ux * ux - y * y))
  const v = new THREE.Vector3(ux, y, uz)
  sculpt(v)
  return v.z
}

/** Points scattered inside the head volume for the inner "neural" lattice. */
export function innerPoints(count: number) {
  const arr = new Float32Array(count * 3)
  let i = 0
  while (i < count) {
    const x = (Math.random() * 2 - 1) * 0.62
    const y = (Math.random() * 2 - 1) * 0.85
    const z = (Math.random() * 2 - 1) * 0.72
    if ((x * x) / 0.38 + (y * y) / 0.72 + (z * z) / 0.52 > 1) continue
    if (y < -0.3) continue
    arr.set([x, y + 0.05, z - 0.05], i * 3)
    i++
  }
  return arr
}
