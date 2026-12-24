import { RoundedBox } from '@react-three/drei'
import { Label } from '../Label'
import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useAppStore } from '../../store/useAppStore'
import { COLORS, mat } from '../materials'

const UNITS = 11
const UNIT_H = 0.155
const LEDS_PER_UNIT = 6

/** Experience — a server cabinet. Its glass door swings open and two units light up for the two roles. */
export function ServerRack({ active, hovered }: { active: boolean; hovered: boolean }) {
  const experience = useAppStore((s) => s.content.experience)
  const maintenance = useAppStore((s) => s.maintenance)
  const door = useRef<THREE.Group>(null)
  const leds = useRef<THREE.InstancedMesh>(null)
  const highlighted = useMemo(() => [2, 6].slice(0, Math.max(1, experience.length)), [experience.length])

  const ledCount = UNITS * LEDS_PER_UNIT
  const phases = useMemo(() => Array.from({ length: ledCount }, () => Math.random() * 10), [ledCount])
  const color = useMemo(() => new THREE.Color(), [])

  useLayoutEffect(() => {
    const m = leds.current
    if (!m) return
    const o = new THREE.Object3D()
    let i = 0
    for (let u = 0; u < UNITS; u++) {
      for (let l = 0; l < LEDS_PER_UNIT; l++) {
        o.position.set(0.22 + l * 0.032, 0.18 + u * (UNIT_H + 0.035) + UNIT_H / 2, 0.462)
        o.updateMatrix()
        m.setMatrixAt(i, o.matrix)
        m.setColorAt(i, COLORS.ok)
        i++
      }
    }
    m.instanceMatrix.needsUpdate = true
  }, [])

  useFrame((state) => {
    const t = state.clock.elapsedTime
    if (door.current) {
      const target = active ? -1.9 : hovered ? -0.35 : 0
      door.current.rotation.y = THREE.MathUtils.lerp(door.current.rotation.y, target, 0.06)
    }
    const m = leds.current
    if (!m) return
    for (let i = 0; i < ledCount; i++) {
      const unit = Math.floor(i / LEDS_PER_UNIT)
      const isRole = highlighted.includes(unit)
      const blink = Math.sin(t * (2 + (i % 5)) + phases[i]) > (active ? -0.2 : 0.35)
      if (maintenance) color.copy(COLORS.alert).multiplyScalar(blink ? 1.6 : 0.15)
      else if (isRole && active) color.copy(COLORS.amber).multiplyScalar(blink ? 2 : 0.6)
      else color.copy(i % 7 === 0 ? COLORS.amber : COLORS.ok).multiplyScalar(blink ? 1.4 : 0.08)
      m.setColorAt(i, color)
    }
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  })

  return (
    <group position={[0, 0, -0.1]}>
      {/* cabinet shell — its front face sits behind the units, with a frame around the opening */}
      <RoundedBox args={[1.0, 2.36, 0.86]} radius={0.025} position={[0, 1.18, -0.05]} castShadow receiveShadow material={mat.graphite} />
      <mesh position={[0, 1.18, 0.385]} material={mat.black}>
        <boxGeometry args={[0.9, 2.2, 0.01]} />
      </mesh>
      {[-0.475, 0.475].map((x) => (
        <mesh key={x} position={[x, 1.18, 0.44]} material={mat.graphite} castShadow>
          <boxGeometry args={[0.05, 2.36, 0.12]} />
        </mesh>
      ))}
      {[0.035, 2.325].map((y) => (
        <mesh key={y} position={[0, y, 0.44]} material={mat.graphite}>
          <boxGeometry args={[1.0, 0.07, 0.12]} />
        </mesh>
      ))}

      {/* server units */}
      {Array.from({ length: UNITS }).map((_, u) => {
        const y = 0.18 + u * (UNIT_H + 0.035) + UNIT_H / 2
        const role = highlighted.indexOf(u)
        return (
          <group key={u} position={[0, y, 0.44]}>
            <RoundedBox args={[0.82, UNIT_H, 0.04]} radius={0.008} material={role >= 0 && active ? mat.steel : mat.graphiteMatte} />
            {/* vent slits */}
            {Array.from({ length: 7 }).map((__, k) => (
              <mesh key={k} position={[-0.34 + k * 0.045, 0, 0.022]}>
                <boxGeometry args={[0.022, UNIT_H * 0.6, 0.002]} />
                <meshStandardMaterial color="#08090a" />
              </mesh>
            ))}
            {role >= 0 && (
              <mesh position={[0.02, -UNIT_H / 2 + 0.012, 0.022]} material={active ? mat.amber : mat.amberDim}>
                <boxGeometry args={[0.4, 0.006, 0.002]} />
              </mesh>
            )}
            {role >= 0 && experience[role] && (
              <Label position={[-0.62, 0, 0.1]} visible={active} className="world-tag">
                <span>{experience[role].company}</span>
              </Label>
            )}
          </group>
        )
      })}

      <instancedMesh ref={leds} args={[undefined, undefined, ledCount]}>
        <boxGeometry args={[0.012, 0.012, 0.004]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>

      {/* glass door, hinged on the left edge */}
      <group ref={door} position={[-0.49, 1.18, 0.5]}>
        <mesh position={[0.49, 0, 0.005]} material={mat.glass}>
          <boxGeometry args={[0.97, 2.3, 0.01]} />
        </mesh>
        <mesh position={[0.9, 0, 0.03]} material={mat.brushed}>
          <boxGeometry args={[0.02, 0.4, 0.03]} />
        </mesh>
      </group>

      {/* cable tray on top */}
      <mesh position={[0, 2.4, -0.2]} material={mat.steel}>
        <boxGeometry args={[1.0, 0.04, 0.3]} />
      </mesh>
      <mesh position={[0, 0.02, 0.6]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[1.0, 0.3]} />
        <meshBasicMaterial color={active ? '#e9a650' : '#2b2b2b'} transparent opacity={0.25} />
      </mesh>
    </group>
  )
}
