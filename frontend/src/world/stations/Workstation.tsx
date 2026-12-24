import { RoundedBox } from '@react-three/drei'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useAppStore } from '../../store/useAppStore'
import { FONT_MONO, makeCanvasTexture, mat } from '../materials'

/** About — a quiet desk at night with a terminal that types out a self-introduction. */
export function Workstation({ active, hovered }: { active: boolean; hovered: boolean }) {
  const profile = useAppStore((s) => s.content.profile)
  const pushToast = useAppStore((s) => s.pushToast)
  const screenLight = useRef<THREE.PointLight>(null)
  const duck = useRef<THREE.Group>(null)

  const script = useMemo(
    () => [
      { p: true, t: 'whoami' },
      { p: false, t: profile.name },
      { p: true, t: 'cat role.txt' },
      { p: false, t: profile.headline },
      { p: true, t: 'uptime --career' },
      { p: false, t: 'up since 2026 · learning daily' },
      { p: true, t: 'open ./about' },
    ],
    [profile.name, profile.headline],
  )

  const state = useRef({ chars: 0, last: 0 })
  const totalChars = useMemo(() => script.reduce((n, l) => n + l.t.length + 1, 0), [script])

  const screen = useMemo(
    () =>
      makeCanvasTexture(1024, 600, (ctx, w, h) => {
        ctx.fillStyle = '#0a0c0e'
        ctx.fillRect(0, 0, w, h)
        // faint scanlines
        ctx.fillStyle = 'rgba(255,255,255,0.018)'
        for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1)
        ctx.font = `500 30px ${FONT_MONO}`
        ctx.textBaseline = 'top'
        let remaining = state.current.chars
        let y = 48
        for (const line of script) {
          if (remaining <= 0) break
          const shown = line.t.slice(0, Math.max(0, remaining))
          remaining -= line.t.length + 1
          let x = 52
          if (line.p) {
            ctx.fillStyle = '#e9a650'
            ctx.fillText('shivam@nightshift', x, y)
            x += ctx.measureText('shivam@nightshift').width
            ctx.fillStyle = '#7d786f'
            ctx.fillText(':~$ ', x, y)
            x += ctx.measureText(':~$ ').width
            ctx.fillStyle = '#ece7dc'
          } else {
            ctx.fillStyle = '#b4aea3'
          }
          ctx.fillText(shown, x, y)
          if (remaining <= 0 && Math.floor(performance.now() / 500) % 2 === 0) {
            ctx.fillStyle = '#e9a650'
            ctx.fillRect(x + ctx.measureText(shown).width + 4, y + 2, 16, 30)
          }
          y += 56
        }
      }),
    [script],
  )

  useFrame((frame, delta) => {
    const s = state.current
    s.last += delta
    const speed = active ? 0.028 : 0.05
    if (s.last > speed) {
      s.last = 0
      if (s.chars < totalChars) s.chars += 1
      else if (!active && Math.random() < 0.004) s.chars = 0 // replay occasionally
      screen.redraw()
    }
    if (screenLight.current) {
      const target = active ? 2.2 : hovered ? 1.6 : 1.0
      screenLight.current.intensity = THREE.MathUtils.lerp(screenLight.current.intensity, target, 0.08)
    }
    if (duck.current) duck.current.rotation.y = Math.sin(frame.clock.elapsedTime * 0.6) * 0.25 + 0.6
  })

  const quack = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    pushToast({
      title: 'Rubber duck debugging session started',
      body: 'The duck listened carefully, then asked: “Have you checked the execution plan?”',
    })
  }

  return (
    <group>
      {/* desk */}
      <RoundedBox args={[2.3, 0.06, 1.0]} radius={0.02} position={[0, 0.76, 0]} castShadow receiveShadow material={mat.graphite} />
      {[-1.05, 1.05].map((x) => (
        <mesh key={x} position={[x, 0.38, 0]} castShadow material={mat.graphiteMatte}>
          <boxGeometry args={[0.06, 0.76, 0.9]} />
        </mesh>
      ))}
      <mesh position={[0, 0.7, -0.42]} material={mat.amberDim}>
        <boxGeometry args={[2.1, 0.008, 0.008]} />
      </mesh>

      {/* monitor */}
      <group position={[0, 1.36, -0.22]} rotation={[-0.05, 0, 0]}>
        <RoundedBox args={[1.26, 0.76, 0.045]} radius={0.015} castShadow material={mat.black} />
        <mesh position={[0, 0, 0.024]}>
          <planeGeometry args={[1.2, 0.7]} />
          <meshBasicMaterial map={screen.texture} toneMapped={false} />
        </mesh>
        <pointLight ref={screenLight} position={[0, 0, 0.5]} color="#e9c08a" intensity={1} distance={2.6} decay={2} />
      </group>
      <mesh position={[0, 0.95, -0.28]} material={mat.steel}>
        <boxGeometry args={[0.06, 0.34, 0.04]} />
      </mesh>
      <mesh position={[0, 0.8, -0.26]} material={mat.steel}>
        <boxGeometry args={[0.36, 0.02, 0.22]} />
      </mesh>

      {/* keyboard + trackpad */}
      <RoundedBox args={[0.82, 0.025, 0.26]} radius={0.008} position={[-0.08, 0.805, 0.18]} material={mat.graphiteMatte} />
      <mesh position={[-0.08, 0.82, 0.18]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[0.76, 0.2]} />
        <meshStandardMaterial color="#202328" roughness={0.6} metalness={0.3} />
      </mesh>
      <RoundedBox args={[0.22, 0.012, 0.18]} radius={0.005} position={[0.55, 0.8, 0.2]} material={mat.graphite} />

      {/* mug */}
      <mesh position={[0.86, 0.85, -0.05]} castShadow material={mat.bone}>
        <cylinderGeometry args={[0.055, 0.05, 0.13, 24]} />
      </mesh>

      {/* chair */}
      <group position={[1.05, 0, 0.95]} rotation-y={-0.75}>
        <RoundedBox args={[0.62, 0.08, 0.58]} radius={0.03} position={[0, 0.52, 0]} castShadow material={mat.graphiteMatte} />
        <RoundedBox args={[0.6, 0.7, 0.07]} radius={0.03} position={[0, 0.92, 0.28]} rotation-x={0.08} castShadow material={mat.graphiteMatte} />
        <mesh position={[0, 0.26, 0]} material={mat.steel}>
          <cylinderGeometry args={[0.03, 0.03, 0.48, 12]} />
        </mesh>
        <mesh position={[0, 0.03, 0]} material={mat.steel}>
          <cylinderGeometry args={[0.3, 0.32, 0.04, 5]} />
        </mesh>
      </group>

      {/* easter egg: the debugging duck */}
      <group ref={duck} position={[-0.86, 0.79, -0.12]} scale={0.9} onClick={quack}>
        <mesh position={[0, 0.06, 0]} castShadow>
          <sphereGeometry args={[0.07, 20, 16]} />
          <meshStandardMaterial color="#e8c547" roughness={0.45} />
        </mesh>
        <mesh position={[0.04, 0.14, 0]}>
          <sphereGeometry args={[0.045, 20, 16]} />
          <meshStandardMaterial color="#e8c547" roughness={0.45} />
        </mesh>
        <mesh position={[0.088, 0.135, 0]} rotation-z={-Math.PI / 2}>
          <coneGeometry args={[0.018, 0.04, 12]} />
          <meshStandardMaterial color="#d9822b" roughness={0.5} />
        </mesh>
      </group>
    </group>
  )
}
