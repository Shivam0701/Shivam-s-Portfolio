import { RoundedBox } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { Certification } from '../../data/types'
import { useAppStore } from '../../store/useAppStore'
import { FONT_BODY, FONT_DISPLAY, FONT_MONO, makeCanvasTexture, mat } from '../materials'

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const words = text.split(' ')
  const lines: string[] = []
  let line = ''
  for (const w of words) {
    const test = line ? `${line} ${w}` : w
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line)
      line = w
    } else line = test
  }
  if (line) lines.push(line)
  return lines
}

function Plaque({ cert, position, index, active }: { cert: Certification; position: [number, number, number]; index: number; active: boolean }) {
  const ref = useRef<THREE.Group>(null)
  const tex = useMemo(
    () =>
      makeCanvasTexture(512, 340, (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, w, h)
        g.addColorStop(0, '#1d2025')
        g.addColorStop(1, '#121418')
        ctx.fillStyle = g
        ctx.fillRect(0, 0, w, h)
        ctx.strokeStyle = 'rgba(233,166,80,0.55)'
        ctx.lineWidth = 2
        ctx.strokeRect(14, 14, w - 28, h - 28)
        ctx.fillStyle = '#e9a650'
        ctx.font = `500 22px ${FONT_MONO}`
        ctx.fillText(cert.issuer.toUpperCase(), 40, 66)
        ctx.fillStyle = '#ece7dc'
        ctx.font = `44px ${FONT_DISPLAY}`
        wrap(ctx, cert.title, w - 80)
          .slice(0, 3)
          .forEach((l, i) => ctx.fillText(l, 40, 132 + i * 48))
        ctx.fillStyle = '#7d786f'
        ctx.font = `400 20px ${FONT_BODY}`
        if (cert.period) ctx.fillText(cert.period, 40, h - 44)
      }),
    [cert],
  )

  useFrame((state) => {
    if (!ref.current) return
    const t = state.clock.elapsedTime
    const z = active ? 0.06 + Math.sin(t * 1.4 + index) * 0.02 : 0
    ref.current.position.z = THREE.MathUtils.lerp(ref.current.position.z, position[2] + z, 0.08)
  })

  return (
    <group ref={ref} position={position}>
      <RoundedBox args={[0.6, 0.4, 0.025]} radius={0.008} castShadow material={mat.graphite} />
      <mesh position={[0, 0, 0.0135]}>
        <planeGeometry args={[0.57, 0.378]} />
        <meshStandardMaterial map={tex.texture} roughness={0.35} metalness={0.2} emissive="#ffffff" emissiveMap={tex.texture} emissiveIntensity={0.28} />
      </mesh>
    </group>
  )
}

/** Certifications — a gallery wall of engraved plaques. */
export function CertificationWall({ active }: { active: boolean; hovered: boolean }) {
  const certs = useAppStore((s) => s.content.certifications)
  const cols = certs.length > 6 ? 4 : 3
  const rows = Math.ceil(certs.length / cols)
  const wallW = cols * 0.68 + 0.2
  const wallH = rows * 0.48 + 0.3

  return (
    <group position={[0, 0, -0.2]}>
      {/* free-standing wall */}
      <RoundedBox args={[wallW, wallH, 0.08]} radius={0.02} position={[0, 0.55 + wallH / 2, -0.05]} castShadow receiveShadow material={mat.graphiteMatte} />
      {[-wallW / 2 + 0.12, wallW / 2 - 0.12].map((x) => (
        <mesh key={x} position={[x, 0.28, -0.05]} material={mat.steel}>
          <boxGeometry args={[0.06, 0.56, 0.3]} />
        </mesh>
      ))}
      <mesh position={[0, 0.55 + wallH + 0.05, 0.1]} rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[0.01, 0.01, wallW * 0.8, 8]} />
        <meshStandardMaterial color="#e9a650" emissive="#e9a650" emissiveIntensity={active ? 2 : 0.6} toneMapped={false} />
      </mesh>
      {certs.map((c, i) => {
        const row = Math.floor(i / cols)
        const inRow = Math.min(cols, certs.length - row * cols)
        const col = i % cols
        const x = (col - (inRow - 1) / 2) * 0.68
        const y = 0.55 + wallH - 0.15 - 0.24 - row * 0.48
        return <Plaque key={c.id} cert={c} index={i} active={active} position={[x, y, 0.01]} />
      })}
    </group>
  )
}
