import { RoundedBox } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useAppStore } from '../../store/useAppStore'
import { FONT_DISPLAY, FONT_MONO, makeCanvasTexture, mat } from '../materials'

/** Education — a lectern with an open book, a turning page and a floating mortarboard. */
export function EducationArchive({ active, hovered }: { active: boolean; hovered: boolean }) {
  const edu = useAppStore((s) => s.content.education[0])
  const cap = useRef<THREE.Group>(null)
  const page = useRef<THREE.Group>(null)

  const pageTex = useMemo(
    () =>
      makeCanvasTexture(512, 640, (ctx, w, h) => {
        ctx.fillStyle = '#e4dccb'
        ctx.fillRect(0, 0, w, h)
        ctx.fillStyle = '#2a2520'
        ctx.font = `64px ${FONT_DISPLAY}`
        ctx.fillText('B.Tech', 48, 120)
        ctx.font = `30px ${FONT_DISPLAY}`
        ctx.fillText('Computer Science', 48, 170)
        ctx.fillText('& Engineering', 48, 206)
        ctx.font = `500 20px ${FONT_MONO}`
        ctx.fillStyle = '#6d6458'
        ctx.fillText((edu?.institution ?? '').toUpperCase().slice(0, 32), 48, 270)
        ctx.fillText(edu?.period ?? '', 48, 302)
        ctx.fillStyle = '#9a6a2c'
        ctx.fillText(edu?.score ?? '', 48, 334)
        ctx.fillStyle = 'rgba(40,35,30,0.18)'
        for (let y = 400; y < h - 60; y += 26) ctx.fillRect(48, y, w - 96 - (y % 3) * 40, 2)
      }),
    [edu],
  )

  useFrame((state) => {
    const t = state.clock.elapsedTime
    if (cap.current) {
      cap.current.rotation.y = t * (active ? 0.5 : 0.25)
      const lift = active ? 2.05 : hovered ? 1.95 : 1.85
      cap.current.position.y = THREE.MathUtils.lerp(cap.current.position.y, lift + Math.sin(t * 1.1) * 0.04, 0.08)
    }
    if (page.current) {
      const flip = active ? (Math.sin(t * 0.9) * 0.5 + 0.5) * Math.PI * 0.92 : Math.PI - 0.1 - Math.abs(Math.sin(t * 1.5)) * 0.05
      page.current.rotation.z = THREE.MathUtils.lerp(page.current.rotation.z, flip, 0.08)
    }
  })

  return (
    <group>
      {/* lectern */}
      <RoundedBox args={[0.9, 1.0, 0.6]} radius={0.03} position={[0, 0.5, 0]} castShadow receiveShadow material={mat.graphite} />
      <mesh position={[0, 0.5, 0.302]} material={mat.amberDim}>
        <boxGeometry args={[0.006, 0.8, 0.004]} />
      </mesh>
      <group position={[0, 1.06, 0]} rotation-x={0.32}>
        <RoundedBox args={[1.0, 0.04, 0.7]} radius={0.012} castShadow material={mat.graphiteMatte} />
        {/* open book: two halves */}
        <group position={[0, 0.04, 0]}>
          <mesh position={[-0.22, 0.012, 0]} rotation-z={0.06} castShadow>
            <boxGeometry args={[0.42, 0.025, 0.56]} />
            <meshStandardMaterial color="#e4dccb" roughness={0.9} />
          </mesh>
          <mesh position={[0.22, 0.012, 0]} rotation-z={-0.06} castShadow>
            <boxGeometry args={[0.42, 0.025, 0.56]} />
            <meshStandardMaterial map={pageTex.texture} roughness={0.9} />
          </mesh>
          {/* turning page hinged at the spine */}
          <group ref={page} position={[0, 0.03, 0]}>
            <mesh position={[0.2, 0, 0]} rotation-x={-Math.PI / 2}>
              <planeGeometry args={[0.4, 0.54]} />
              <meshStandardMaterial color="#ece4d3" roughness={0.9} side={THREE.DoubleSide} />
            </mesh>
          </group>
        </group>
      </group>

      {/* mortarboard */}
      <group ref={cap} position={[0, 1.85, 0]}>
        <mesh rotation-y={Math.PI / 4} castShadow>
          <boxGeometry args={[0.42, 0.018, 0.42]} />
          <meshStandardMaterial color="#121316" metalness={0.2} roughness={0.6} />
        </mesh>
        <mesh position={[0, -0.06, 0]}>
          <cylinderGeometry args={[0.13, 0.14, 0.11, 32]} />
          <meshStandardMaterial color="#121316" metalness={0.2} roughness={0.6} />
        </mesh>
        <mesh position={[0.15, -0.05, 0.0]} material={mat.amber}>
          <cylinderGeometry args={[0.006, 0.006, 0.12, 6]} />
        </mesh>
      </group>
    </group>
  )
}
