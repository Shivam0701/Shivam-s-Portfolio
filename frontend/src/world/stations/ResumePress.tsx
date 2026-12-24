import { RoundedBox } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useAppStore } from '../../store/useAppStore'
import { FONT_DISPLAY, FONT_MONO, makeCanvasTexture, mat } from '../materials'

/** Resume — a kiosk that feeds a printed page up out of its slot. */
export function ResumePress({ active, hovered }: { active: boolean; hovered: boolean }) {
  const name = useAppStore((s) => s.content.profile.name)
  const sheet = useRef<THREE.Group>(null)
  const led = useRef<THREE.MeshStandardMaterial>(null)

  const tex = useMemo(
    () =>
      makeCanvasTexture(420, 594, (ctx, w, h) => {
        ctx.fillStyle = '#efe9dd'
        ctx.fillRect(0, 0, w, h)
        ctx.fillStyle = '#1b1a18'
        ctx.font = `46px ${FONT_DISPLAY}`
        ctx.fillText(name, 34, 76)
        ctx.font = `500 13px ${FONT_MONO}`
        ctx.fillStyle = '#9a6a2c'
        ctx.fillText('RESUME · DATABASE ADMINISTRATION', 34, 104)
        ctx.fillStyle = 'rgba(27,26,24,0.85)'
        ctx.fillRect(34, 124, w - 68, 1.5)
        let y = 160
        for (let block = 0; block < 5; block++) {
          ctx.fillStyle = '#1b1a18'
          ctx.fillRect(34, y, 90 + block * 7, 9)
          y += 22
          for (let l = 0; l < 4; l++) {
            ctx.fillStyle = 'rgba(27,26,24,0.22)'
            ctx.fillRect(34, y, w - 68 - ((l * 37 + block * 19) % 90), 5)
            y += 13
          }
          y += 16
        }
      }),
    [name],
  )

  useFrame((state) => {
    const t = state.clock.elapsedTime
    if (sheet.current) {
      const target = active ? 1.86 : hovered ? 1.4 : 1.06
      sheet.current.position.y = THREE.MathUtils.lerp(sheet.current.position.y, target, 0.06)
      sheet.current.rotation.x = -0.12 + Math.sin(t * 1.3) * 0.015
    }
    if (led.current) led.current.emissiveIntensity = 0.8 + (Math.sin(t * 3) * 0.5 + 0.5) * (active ? 2.4 : 1)
  })

  return (
    <group>
      <RoundedBox args={[0.9, 1.0, 0.62]} radius={0.05} position={[0, 0.5, 0]} castShadow receiveShadow material={mat.graphite} />
      <RoundedBox args={[0.94, 0.08, 0.66]} radius={0.03} position={[0, 1.02, 0]} castShadow material={mat.steel} />
      {/* slot */}
      <mesh position={[0, 1.065, 0.02]} material={mat.black}>
        <boxGeometry args={[0.66, 0.01, 0.05]} />
      </mesh>
      {/* status light + front grill */}
      <mesh position={[0.32, 0.86, 0.312]}>
        <circleGeometry args={[0.018, 24]} />
        <meshStandardMaterial ref={led} color="#e9a650" emissive="#e9a650" toneMapped={false} />
      </mesh>
      {Array.from({ length: 5 }).map((_, i) => (
        <mesh key={i} position={[-0.1, 0.32 + i * 0.07, 0.311]}>
          <planeGeometry args={[0.5, 0.012]} />
          <meshStandardMaterial color="#07080a" />
        </mesh>
      ))}
      {/* paper */}
      <group ref={sheet} position={[0, 1.06, 0.02]}>
        <mesh position={[0, -0.3, 0]} castShadow>
          <planeGeometry args={[0.6, 0.6 * (594 / 420)]} />
          <meshStandardMaterial map={tex.texture} roughness={0.95} side={THREE.DoubleSide} />
        </mesh>
      </group>
    </group>
  )
}
