import { Environment, Lightformer, MeshReflectorMaterial } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useAppStore } from '../store/useAppStore'
import { ARC_CENTER, ARC_RADIUS } from './layout'

function Floor({ quality }: { quality: 'high' | 'low' }) {
  return (
    <mesh rotation-x={-Math.PI / 2} receiveShadow>
      <circleGeometry args={[40, 64]} />
      {quality === 'high' ? (
        <MeshReflectorMaterial
          resolution={512}
          blur={[400, 120]}
          mixBlur={1}
          mixStrength={22}
          mixContrast={1}
          roughness={0.92}
          depthScale={1}
          minDepthThreshold={0.85}
          color="#0b0c0e"
          metalness={0.55}
          mirror={0}
        />
      ) : (
        <meshStandardMaterial color="#0d0e11" roughness={0.85} metalness={0.2} />
      )}
    </mesh>
  )
}

/** Engraved floor lines: the walkway arc and radial guides. */
function FloorMarks() {
  const geo = useMemo(() => {
    const pts: number[] = []
    const seg = 160
    const r = ARC_RADIUS + 2.1
    for (let i = 0; i < seg; i++) {
      const a0 = -Math.PI * 0.55 + (i / seg) * Math.PI * 1.1
      const a1 = -Math.PI * 0.55 + ((i + 1) / seg) * Math.PI * 1.1
      pts.push(Math.sin(a0) * r, 0.003, ARC_CENTER.z - Math.cos(a0) * r)
      pts.push(Math.sin(a1) * r, 0.003, ARC_CENTER.z - Math.cos(a1) * r)
    }
    for (let i = 0; i < 24; i++) {
      const a = -Math.PI * 0.55 + (i / 23) * Math.PI * 1.1
      pts.push(Math.sin(a) * 3.2, 0.003, ARC_CENTER.z - Math.cos(a) * 3.2)
      pts.push(Math.sin(a) * (r - 0.4), 0.003, ARC_CENTER.z - Math.cos(a) * (r - 0.4))
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    return g
  }, [])
  return (
    <lineSegments geometry={geo}>
      <lineBasicMaterial color="#e9e2d4" transparent opacity={0.055} />
    </lineSegments>
  )
}

/** Slow-drifting dust motes in the light. Cheap: one Points object. */
function Dust({ count }: { count: number }) {
  const ref = useRef<THREE.Points>(null)
  const geo = useMemo(() => {
    const arr = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      arr[i * 3] = (Math.random() - 0.5) * 30
      arr[i * 3 + 1] = Math.random() * 7
      arr[i * 3 + 2] = (Math.random() - 0.5) * 24 - 2
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3))
    return g
  }, [count])
  useFrame((_, delta) => {
    if (ref.current) {
      ref.current.rotation.y += delta * 0.006
      ref.current.position.y = (ref.current.position.y + delta * 0.03) % 1
    }
  })
  return (
    <points ref={ref} geometry={geo}>
      <pointsMaterial color="#d9cdb6" size={0.025} sizeAttenuation transparent opacity={0.45} depthWrite={false} />
    </points>
  )
}

/** Konami-code easter egg: a maintenance window sweeps a scan line across the floor. */
function MaintenanceSweep() {
  const ref = useRef<THREE.Mesh>(null)
  useFrame((state) => {
    if (!ref.current) return
    const p = (state.clock.elapsedTime * 0.25) % 1
    ref.current.position.z = ARC_CENTER.z - ARC_RADIUS - 2 + p * (ARC_RADIUS + 8)
  })
  return (
    <mesh ref={ref} rotation-x={-Math.PI / 2} position-y={0.01}>
      <planeGeometry args={[30, 0.08]} />
      <meshBasicMaterial color="#e0614f" toneMapped={false} transparent opacity={0.8} />
    </mesh>
  )
}

export function Atmosphere({ quality }: { quality: 'high' | 'low' }) {
  const maintenance = useAppStore((s) => s.maintenance)
  const high = quality === 'high'
  return (
    <>
      <color attach="background" args={['#060709']} />
      <fog attach="fog" args={['#060709', 16, 40]} />

      <hemisphereLight args={['#c9d3e0', '#121212', maintenance ? 0.35 : 0.7]} />
      <ambientLight intensity={0.12} />
      {/* key: a high, wide spot over the arc that casts the shadows */}
      <spotLight
        position={[1.5, 15, 6]}
        angle={0.78}
        penumbra={0.85}
        intensity={maintenance ? 1.2 : 3.2}
        color={maintenance ? '#ff7766' : '#f3e6cf'}
        castShadow={high}
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        decay={0}
      />
      {/* fill from the visitor's side: the stations all face this way */}
      <directionalLight position={[0, 6, 16]} intensity={maintenance ? 0.3 : 1.0} color="#efe4d2" />
      {/* cool rim from behind the arc */}
      <directionalLight position={[-6, 5, -14]} intensity={1.1} color="#a9c6dc" />

      {/* Studio light rig used only for reflections on metal and glass. Rendered once — no external HDR file. */}
      <Environment resolution={high ? 256 : 64} frames={1}>
        <Lightformer form="rect" intensity={2.2} color="#f2e6d0" position={[0, 6, 4]} scale={[10, 2, 1]} />
        <Lightformer form="rect" intensity={0.9} color="#a9dcf5" position={[-8, 2, -2]} rotation-y={Math.PI / 2} scale={[6, 1.2, 1]} />
        <Lightformer form="rect" intensity={0.7} color="#e9a650" position={[8, 1.5, -1]} rotation-y={-Math.PI / 2} scale={[6, 0.6, 1]} />
        <Lightformer form="ring" intensity={0.6} color="#ffffff" position={[0, 8, -10]} scale={4} />
      </Environment>

      <Floor quality={quality} />
      <FloorMarks />
      <Dust count={high ? 900 : 260} />
      {maintenance && <MaintenanceSweep />}
    </>
  )
}
