import type { ThreeEvent } from '@react-three/fiber'
import { useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { STATIONS, useAppStore, type StationId } from '../store/useAppStore'
import { Label } from './Label'
import { STATION_POSES } from './layout'

let pool: THREE.CanvasTexture | null = null
function poolTexture() {
  if (pool) return pool
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, 'rgba(243,230,207,0.55)')
  g.addColorStop(0.45, 'rgba(243,230,207,0.16)')
  g.addColorStop(1, 'rgba(243,230,207,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  pool = new THREE.CanvasTexture(c)
  pool.colorSpace = THREE.SRGBColorSpace
  return pool
}

interface Props {
  id: StationId
  labelHeight?: number
  children: (state: { active: boolean; hovered: boolean }) => ReactNode
}

/**
 * Places a station on the arc, wires pointer interaction and renders an accessible
 * DOM label (a real <button>) that also works with keyboard and screen readers.
 */
export function Station({ id, labelHeight = 2.7, children }: Props) {
  const pose = STATION_POSES[id]
  const active = useAppStore((s) => s.station === id)
  const anyActive = useAppStore((s) => s.station !== null)
  const hovered = useAppStore((s) => s.hovered === id)
  const shiraOpen = useAppStore((s) => s.shiraOpen)
  const openStation = useAppStore((s) => s.openStation)
  const setHovered = useAppStore((s) => s.setHovered)
  const meta = STATIONS.find((s) => s.id === id)!
  const group = useRef<THREE.Group>(null)

  const onOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    setHovered(id)
    document.body.style.cursor = 'pointer'
  }
  const onOut = () => {
    if (useAppStore.getState().hovered === id) setHovered(null)
    document.body.style.cursor = ''
  }
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!active) openStation(id)
  }

  return (
    <group ref={group} position={pose.position} rotation={[0, pose.rotationY, 0]}>
      <group onPointerOver={onOver} onPointerOut={onOut} onClick={onClick}>
        {children({ active, hovered })}
      </group>

      {/* pool of light on the floor (a cheap stand-in for a per-station spotlight) */}
      <mesh rotation-x={-Math.PI / 2} position-y={0.006}>
        <circleGeometry args={[2.2, 48]} />
        <meshBasicMaterial map={poolTexture()} transparent opacity={active ? 0.55 : hovered ? 0.42 : 0.28} depthWrite={false} toneMapped={false} />
      </mesh>
      {/* floor marker */}
      <mesh rotation-x={-Math.PI / 2} position-y={0.004} receiveShadow>
        <ringGeometry args={[1.55, 1.57, 96]} />
        <meshBasicMaterial color={active || hovered ? '#e9a650' : '#3a3a3a'} transparent opacity={0.8} />
      </mesh>

      <Label position={[0, labelHeight, 0]} visible={!anyActive && !shiraOpen}>
          <button
            tabIndex={!anyActive && !shiraOpen ? 0 : -1}
            type="button"
            className={`station-label${hovered ? ' is-hovered' : ''}`}
            onClick={() => openStation(id)}
            onMouseEnter={() => setHovered(id)}
            onMouseLeave={() => setHovered(null)}
            onFocus={() => setHovered(id)}
            onBlur={() => setHovered(null)}
            aria-label={`Open ${meta.label} — ${meta.hint}`}
          >
            <span className="station-label__index">{meta.index}</span>
            <span className="station-label__text">{meta.label}</span>
          </button>
      </Label>
    </group>
  )
}
