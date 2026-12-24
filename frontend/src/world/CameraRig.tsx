import { OrbitControls } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import gsap from 'gsap'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { useAppStore } from '../store/useAppStore'
import { focusPose, OVERVIEW, OVERVIEW_SHIFT, overviewPose } from './layout'

/**
 * Two modes:
 *  - overview: constrained orbit (drag / touch) around the arc, with a gentle idle parallax.
 *  - focused: GSAP flies the camera to the station; orbit is disabled until the panel closes.
 */
export function CameraRig() {
  const station = useAppStore((s) => s.station)
  const shiraOpen = useAppStore((s) => s.shiraOpen)
  const reducedMotion = useAppStore((s) => s.reducedMotion)
  const controls = useRef<OrbitControlsImpl>(null)
  const { camera, size, pointer } = useThree()
  const flying = useRef(false)
  const intro = useRef(true)
  const introTween = useRef<gsap.core.Tween | null>(null)
  // Vertical projection shift: the overview sits low in the frame, focused views are centred.
  const shift = useRef({ k: station ? 0 : OVERVIEW_SHIFT, applied: -1, w: 0, h: 0 })

  // Opening shot: drift down from high above into the overview.
  useEffect(() => {
    const ov = overviewPose(size.width / size.height)
    if (reducedMotion || useAppStore.getState().station) {
      camera.position.copy(ov.position)
      intro.current = false
      return
    }
    camera.position.set(ov.position.x + 3.5, ov.position.y + 4, ov.position.z + 4.5)
    flying.current = true
    const tween = (introTween.current = gsap.to(camera.position, {
      ...vec(ov.position),
      duration: 3.2,
      ease: 'power3.inOut',
      onComplete: () => {
        flying.current = false
        intro.current = false
      },
    }))
    return () => {
      tween.kill()
    }
  }, [])

  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__rig = { camera, controls }
  }, [camera])

  // Limits are set imperatively (not as props) so re-renders can't re-apply them mid-flight.
  useEffect(() => {
    if (controls.current && !useAppStore.getState().station) setLimits(controls.current, true)
  }, [])

  const first = useRef(true)
  const aspectKey = Math.round((size.width / size.height) * 10)
  useEffect(() => {
    const c = controls.current
    // Hidden (classic view) canvases measure 0×0; never fly to a NaN pose.
    if (!c || !size.width || !size.height) return
    if (first.current) {
      first.current = false
      // A station picked before the world finished loading still gets its flight.
      if (!station) return
    }
    // A flight always wins over the opening shot.
    introTween.current?.kill()
    intro.current = false
    const aspect = size.width / size.height
    const pose = station ? focusPose(station, aspect) : overviewPose(aspect)
    const duration = reducedMotion ? 0 : station ? 1.6 : 1.4

    flying.current = true
    c.enabled = false
    // Orbit limits only make sense in the overview; lift them for the flight and focused view.
    setLimits(c, false)
    const tl = gsap.timeline({
      defaults: { duration, ease: 'power3.inOut' },
      onUpdate: () => c.update(),
      onComplete: () => {
        flying.current = false
        if (!station) setLimits(c, true)
        c.enabled = !station && !shiraOpen
      },
    })
    tl.to(camera.position, vec(pose.position), 0)
      .to(c.target, vec(pose.target), 0)
      .to(shift.current, { k: station ? 0 : OVERVIEW_SHIFT }, 0)
    return () => {
      tl.kill()
    }
  }, [station, aspectKey, reducedMotion, camera, shiraOpen])

  useEffect(() => {
    if (controls.current && !flying.current) controls.current.enabled = !station && !shiraOpen
  }, [station, shiraOpen])

  // Subtle pointer parallax while idle in overview (disabled for reduced motion).
  const base = useRef(new THREE.Vector3())
  useFrame(() => {
    const sh = shift.current
    const cam = camera as THREE.PerspectiveCamera
    if (sh.k !== sh.applied || sh.w !== size.width || sh.h !== size.height) {
      sh.applied = sh.k
      sh.w = size.width
      sh.h = size.height
      if (sh.k > 0.001) cam.setViewOffset(size.width, size.height, 0, -sh.k * size.height, size.width, size.height)
      else cam.clearViewOffset()
    }
    const c = controls.current
    if (!c || reducedMotion || station || flying.current || intro.current) return
    base.current.set(pointer.x * 0.35, pointer.y * 0.15, 0)
    c.target.x = THREE.MathUtils.lerp(c.target.x, OVERVIEW.target.x + base.current.x, 0.02)
    c.target.y = THREE.MathUtils.lerp(c.target.y, OVERVIEW.target.y + base.current.y, 0.02)
    c.update()
  })

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      target={OVERVIEW.target}
      enablePan={false}
      enableDamping
      dampingFactor={0.06}
      rotateSpeed={0.5}
      zoomSpeed={0.6}
    />
  )
}

// Keep tweens on wall-clock time: if frames are dropped (slow GPU, background tab),
// the camera still arrives on schedule instead of crawling.
gsap.ticker.lagSmoothing(0)

const vec = (v: THREE.Vector3) => ({ x: v.x, y: v.y, z: v.z })

const LIMITS = {
  minDistance: 7,
  maxDistance: 30,
  minPolarAngle: Math.PI * 0.18,
  maxPolarAngle: Math.PI * 0.47,
  minAzimuthAngle: -Math.PI * 0.45,
  maxAzimuthAngle: Math.PI * 0.45,
}

function setLimits(c: OrbitControlsImpl, on: boolean) {
  if (on) Object.assign(c, LIMITS)
  else
    Object.assign(c, {
      minDistance: 0,
      maxDistance: Infinity,
      minPolarAngle: 0,
      maxPolarAngle: Math.PI,
      minAzimuthAngle: -Infinity,
      maxAzimuthAngle: Infinity,
    })
}
