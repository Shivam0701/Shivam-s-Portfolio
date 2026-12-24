import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import * as THREE from 'three'
import { mat } from '../materials'

const RINGS = 3

/** Contact — a signal mast emitting slow pulses. */
export function ContactBeacon({ active, hovered }: { active: boolean; hovered: boolean }) {
  const rings = useRef<(THREE.Mesh | null)[]>([])
  const lamp = useRef<THREE.MeshStandardMaterial>(null)
  const dish = useRef<THREE.Group>(null)

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime
    const rate = active ? 0.55 : hovered ? 0.45 : 0.28
    rings.current.forEach((r, i) => {
      if (!r) return
      const p = (t * rate + i / RINGS) % 1
      r.scale.setScalar(0.2 + p * 1.6)
      ;(r.material as THREE.MeshBasicMaterial).opacity = (1 - p) * (active ? 0.7 : 0.4)
    })
    if (lamp.current) lamp.current.emissiveIntensity = 1.5 + Math.sin(t * 4) * 0.8
    if (dish.current) dish.current.rotation.y += delta * (active ? 0.6 : 0.15)
  })

  return (
    <group>
      {/* tripod base */}
      {[0, 1, 2].map((i) => {
        const a = (i / 3) * Math.PI * 2
        return (
          <mesh key={i} position={[Math.sin(a) * 0.32, 0.28, Math.cos(a) * 0.32]} rotation={[Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5]} castShadow material={mat.steel}>
            <cylinderGeometry args={[0.018, 0.022, 0.66, 8]} />
          </mesh>
        )
      })}
      <mesh position={[0, 1.4, 0]} castShadow material={mat.brushed}>
        <cylinderGeometry args={[0.025, 0.035, 2.4, 12]} />
      </mesh>
      {/* rotating dish */}
      <group ref={dish} position={[0, 2.0, 0]}>
        <mesh rotation-x={-Math.PI / 2.6} position={[0, 0, 0.12]} castShadow material={mat.bone}>
          <sphereGeometry args={[0.32, 32, 12, 0, Math.PI * 2, 0, Math.PI / 4.5]} />
        </mesh>
        <mesh position={[0, 0.08, 0.3]} rotation-x={Math.PI / 2.8} material={mat.steel}>
          <cylinderGeometry args={[0.008, 0.008, 0.36, 6]} />
        </mesh>
      </group>
      {/* lamp */}
      <mesh position={[0, 2.66, 0]}>
        <sphereGeometry args={[0.05, 20, 16]} />
        <meshStandardMaterial ref={lamp} color="#e9a650" emissive="#e9a650" toneMapped={false} />
      </mesh>
      <pointLight position={[0, 2.66, 0]} color="#e9a650" intensity={active ? 3 : 1.2} distance={3} />
      {/* pulses */}
      {Array.from({ length: RINGS }).map((_, i) => (
        <mesh key={i} ref={(m) => void (rings.current[i] = m)} position={[0, 2.66, 0]} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[0.48, 0.5, 64]} />
          <meshBasicMaterial color="#e9a650" transparent opacity={0.4} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      ))}
    </group>
  )
}
