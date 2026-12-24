import * as THREE from 'three'
import type { StationId } from '../store/useAppStore'

/**
 * Stations stand on an arc behind SHIRA's crystal, all facing the arc's centre,
 * so every object is readable from the opening camera position.
 */
export const ARC_CENTER = new THREE.Vector3(0, 0, 2)
export const ARC_RADIUS = 9

const ORDER: StationId[] = [
  'education',
  'about',
  'experience',
  'skills',
  'projects',
  'certifications',
  'resume',
  'contact',
]
const SPAN = THREE.MathUtils.degToRad(168)

export interface StationPose {
  position: THREE.Vector3
  /** y-rotation so the station's local +z faces the arc centre */
  rotationY: number
  /** unit vector from station toward the centre (on the floor plane) */
  inward: THREE.Vector3
}

export const STATION_POSES = Object.fromEntries(
  ORDER.map((id, i) => {
    const t = ORDER.length === 1 ? 0.5 : i / (ORDER.length - 1)
    const angle = -SPAN / 2 + t * SPAN
    const position = new THREE.Vector3(
      ARC_CENTER.x + Math.sin(angle) * ARC_RADIUS,
      0,
      ARC_CENTER.z - Math.cos(angle) * ARC_RADIUS,
    )
    const inward = ARC_CENTER.clone().sub(position).setY(0).normalize()
    const rotationY = Math.atan2(inward.x, inward.z)
    return [id, { position, rotationY, inward }]
  }),
) as Record<StationId, StationPose>

/** Focus point (what the camera looks at) per station — roughly the object's visual centre. */
export const STATION_FOCUS_HEIGHT: Record<StationId, number> = {
  about: 1.1,
  experience: 1.25,
  skills: 1.55,
  projects: 1.0,
  education: 1.15,
  certifications: 1.25,
  resume: 1.0,
  contact: 2.1,
}

/** Some objects are taller than the rest and need the camera further back. */
const FOCUS_DISTANCE_SCALE: Partial<Record<StationId, number>> = { contact: 1.3 }

export const OVERVIEW = {
  position: new THREE.Vector3(0, 7, 20.5),
  target: new THREE.Vector3(0, 1.7, -2.2),
}

/** Fraction of the screen height the overview is pushed down, leaving the sky for the intro. */
export const OVERVIEW_SHIFT = 0.2

/** Overview pose, pulled back on narrow (portrait) screens so the arc still reads. */
export function overviewPose(aspect: number) {
  if (aspect >= 1.2) return OVERVIEW
  const k = aspect < 0.75 ? 1.7 : 1.3
  const dir = OVERVIEW.position.clone().sub(OVERVIEW.target)
  return { position: OVERVIEW.target.clone().addScaledVector(dir, k), target: OVERVIEW.target.clone() }
}

/**
 * Camera pose for a focused station. The panel covers part of the screen, so the
 * object is pushed to the free side: left on wide screens, up on narrow ones.
 */
export function focusPose(id: StationId, aspect: number) {
  const pose = STATION_POSES[id]
  const height = STATION_FOCUS_HEIGHT[id]
  const narrow = aspect < 0.9
  const distance = (narrow ? 6.2 : 4.6) * (FOCUS_DISTANCE_SCALE[id] ?? 1)
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), pose.inward).normalize()

  const target = pose.position.clone().setY(height)
  const position = target
    .clone()
    .addScaledVector(pose.inward, distance)
    .add(new THREE.Vector3(0, narrow ? 1.1 : 0.7, 0))

  if (narrow) {
    // Bottom sheet: look lower so the object sits in the upper part of the screen.
    target.y -= 1.0
  } else {
    // Side panel on the right: shift the view right so the object sits left of centre.
    const shift = 1.35
    target.addScaledVector(right, shift)
    position.addScaledVector(right, shift)
  }
  return { position, target }
}
