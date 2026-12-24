import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { useRef, useState } from 'react'
import * as THREE from 'three'
import { useAppStore } from '../store/useAppStore'
import { Label } from './Label'
import { ARC_CENTER } from './layout'
import { mat } from './materials'

/** The entry point to SHIRA: a cut crystal hovering over a plinth at the centre of the arc. */
export function ShiraCrystal({ quality }: { quality: 'high' | 'low' }) {
  const setShiraOpen = useAppStore((s) => s.setShiraOpen)
  const anyActive = useAppStore((s) => s.station !== null)
  const shiraOpen = useAppStore((s) => s.shiraOpen)
  const crystal = useRef<THREE.Mesh>(null)
  const inner = useRef<THREE.Mesh>(null)
  const light = useRef<THREE.PointLight>(null)
  const [hovered, setHovered] = useState(false)

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime
    if (crystal.current) {
      crystal.current.rotation.y += delta * (hovered ? 0.7 : 0.22)
      crystal.current.position.y = 1.55 + Math.sin(t * 0.9) * 0.06
    }
    if (inner.current) {
      inner.current.rotation.y -= delta * 0.6
      inner.current.rotation.x += delta * 0.25
      inner.current.position.y = crystal.current?.position.y ?? 1.55
      const pulse = 0.85 + Math.sin(t * 2.1) * 0.15
      inner.current.scale.setScalar(pulse * (hovered ? 1.12 : 1))
    }
    if (light.current) light.current.intensity = THREE.MathUtils.lerp(light.current.intensity, hovered ? 5 : 2.4, 0.08)
  })

  const open = (e?: ThreeEvent<MouseEvent>) => {
    e?.stopPropagation()
    setShiraOpen(true)
  }

  return (
    <group position={[ARC_CENTER.x, 0, ARC_CENTER.z - 2.4]}>
      <mesh position={[0, 0.35, 0]} castShadow receiveShadow material={mat.graphite}>
        <cylinderGeometry args={[0.42, 0.5, 0.7, 6]} />
      </mesh>
      <mesh position={[0, 0.705, 0]} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[0.24, 0.255, 6]} />
        <meshBasicMaterial color="#a9dcf5" toneMapped={false} />
      </mesh>

      <mesh
        ref={crystal}
        position={[0, 1.55, 0]}
        scale={[0.42, 0.7, 0.42]}
        castShadow
        onClick={open}
        onPointerOver={(e) => {
          e.stopPropagation()
          setHovered(true)
          document.body.style.cursor = 'pointer'
        }}
        onPointerOut={() => {
          setHovered(false)
          document.body.style.cursor = ''
        }}
      >
        <octahedronGeometry args={[1, 0]} />
        {quality === 'high' ? (
          // No transmission: it would re-render the whole scene every frame.
          <meshPhysicalMaterial
            color="#bfe3f5"
            transparent
            opacity={0.62}
            roughness={0.04}
            metalness={0.1}
            iridescence={0.6}
            clearcoat={1}
            envMapIntensity={2.2}
            flatShading
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        ) : (
          <meshStandardMaterial color="#a9dcf5" transparent opacity={0.45} roughness={0.1} metalness={0.2} flatShading />
        )}
      </mesh>
      <mesh ref={inner} position={[0, 1.55, 0]}>
        <icosahedronGeometry args={[0.14, 0]} />
        <meshBasicMaterial color="#cfeeff" toneMapped={false} wireframe />
      </mesh>
      <pointLight ref={light} position={[0, 1.55, 0.2]} color="#a9dcf5" intensity={2.4} distance={4.5} />

      <Label position={[0, 2.55, 0]} visible={!anyActive && !shiraOpen}>
          <button tabIndex={!anyActive && !shiraOpen ? 0 : -1} type="button" className="station-label station-label--shira" onClick={() => open()} aria-label="Open SHIRA, your personal digital intelligence">
            <span className="station-label__index">AI</span>
            <span className="station-label__text">SHIRA</span>
          </button>
      </Label>
    </group>
  )
}
