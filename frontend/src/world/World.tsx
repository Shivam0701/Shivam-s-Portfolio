import { AdaptiveDpr, PerformanceMonitor } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { Suspense, useEffect } from 'react'
import * as THREE from 'three'
import { useAppStore } from '../store/useAppStore'
import { Atmosphere } from './Atmosphere'
import { CameraRig } from './CameraRig'
import { OVERVIEW } from './layout'
import { ShiraCrystal } from './ShiraCrystal'
import { Station } from './Station'
import { CertificationWall } from './stations/CertificationWall'
import { ContactBeacon } from './stations/ContactBeacon'
import { EducationArchive } from './stations/EducationArchive'
import { ProjectPortals } from './stations/ProjectPortals'
import { ResumePress } from './stations/ResumePress'
import { ServerRack } from './stations/ServerRack'
import { SkillConstellation } from './stations/SkillConstellation'
import { Workstation } from './stations/Workstation'

function Ready() {
  const setWorldReady = useAppStore((s) => s.setWorldReady)
  useEffect(() => {
    const id = requestAnimationFrame(() => setWorldReady(true))
    return () => cancelAnimationFrame(id)
  }, [setWorldReady])
  return null
}

/** The explorable 3D environment. Loaded lazily so the classic view and HUD paint first. */
const mountedAt = performance.now()

export default function World() {
  const quality = useAppStore((s) => s.quality)
  const setQuality = useAppStore((s) => s.setQuality)
  const shiraOpen = useAppStore((s) => s.shiraOpen)
  const hidden = useAppStore((s) => s.mode !== 'world')
  const closeStation = useAppStore((s) => s.closeStation)
  const high = quality === 'high'

  return (
    <Canvas
      className="world-canvas"
      shadows={high}
      dpr={high ? [1, 1.75] : [0.75, 1]}
      // Stop rendering entirely while SHIRA is on top or the classic view is showing.
      frameloop={shiraOpen || hidden ? 'never' : 'always'}
      gl={{ antialias: high, powerPreference: 'high-performance', alpha: false }}
      camera={{ position: OVERVIEW.position.toArray(), fov: 45, near: 0.1, far: 80 }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping
        gl.toneMappingExposure = 1.2
      }}
      onPointerMissed={() => {
        if (useAppStore.getState().station) closeStation()
      }}
    >
      {/* Auto-drop to low graphics on sustained low FPS (ignoring the first seconds while shaders compile). */}
      <PerformanceMonitor
        flipflops={2}
        onDecline={() => {
          if (high && performance.now() - mountedAt > 6000) setQuality('low')
        }}
      />
      <AdaptiveDpr pixelated={false} />
      <Suspense fallback={null}>
        <Atmosphere quality={quality} />
        <CameraRig />
        <ShiraCrystal quality={quality} />

        <Station id="about">{(s) => <Workstation {...s} />}</Station>
        <Station id="experience" labelHeight={2.95}>{(s) => <ServerRack {...s} />}</Station>
        <Station id="skills" labelHeight={2.95}>{(s) => <SkillConstellation {...s} />}</Station>
        <Station id="projects" labelHeight={2.4}>{(s) => <ProjectPortals {...s} />}</Station>
        <Station id="education" labelHeight={2.6}>{(s) => <EducationArchive {...s} />}</Station>
        <Station id="certifications" labelHeight={2.8}>{(s) => <CertificationWall {...s} />}</Station>
        <Station id="resume" labelHeight={2.3}>{(s) => <ResumePress {...s} />}</Station>
        <Station id="contact" labelHeight={3.1}>{(s) => <ContactBeacon {...s} />}</Station>
        <Ready />
      </Suspense>
    </Canvas>
  )
}
