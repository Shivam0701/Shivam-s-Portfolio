import { Label } from '../Label'
import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useAppStore } from '../../store/useAppStore'
import { COLORS, mat } from '../materials'

function fibonacciSphere(n: number, radius: number) {
  const pts: THREE.Vector3[] = []
  const golden = Math.PI * (3 - Math.sqrt(5))
  for (let i = 0; i < n; i++) {
    const y = n === 1 ? 0 : 1 - (i / (n - 1)) * 2
    const r = Math.sqrt(1 - y * y)
    const theta = golden * i
    pts.push(new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r).multiplyScalar(radius))
  }
  return pts
}

/** Skills — a slowly turning constellation: one hub per category, satellites per skill. */
export function SkillConstellation({ active, hovered }: { active: boolean; hovered: boolean }) {
  const skills = useAppStore((s) => s.content.skills)
  const group = useRef<THREE.Group>(null)
  const nodes = useRef<THREE.InstancedMesh>(null)

  const layout = useMemo(() => {
    const hubs = fibonacciSphere(skills.length, 0.95)
    const satellites: { pos: THREE.Vector3; hub: number }[] = []
    skills.forEach((g, gi) => {
      const hub = hubs[gi]
      const local = fibonacciSphere(g.items.length, 0.3)
      local.forEach((p) => satellites.push({ pos: hub.clone().add(p), hub: gi }))
    })
    const segs: number[] = []
    satellites.forEach((s) => {
      const h = hubs[s.hub]
      segs.push(h.x, h.y, h.z, s.pos.x, s.pos.y, s.pos.z)
    })
    for (let i = 0; i < hubs.length; i++) {
      const a = hubs[i]
      const b = hubs[(i + 1) % hubs.length]
      segs.push(a.x, a.y, a.z, b.x, b.y, b.z)
    }
    const lineGeo = new THREE.BufferGeometry()
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(segs, 3))
    return { hubs, satellites, lineGeo }
  }, [skills])

  useLayoutEffect(() => {
    const m = nodes.current
    if (!m) return
    const o = new THREE.Object3D()
    layout.satellites.forEach((s, i) => {
      o.position.copy(s.pos)
      o.scale.setScalar(1)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
      m.setColorAt(i, i % 4 === 0 ? COLORS.glacier : COLORS.paper)
    })
    m.count = layout.satellites.length
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }, [layout])

  useFrame((state, delta) => {
    const g = group.current
    if (!g) return
    const speed = active ? 0.12 : hovered ? 0.45 : 0.16
    g.rotation.y += delta * speed
    g.position.y = 1.65 + Math.sin(state.clock.elapsedTime * 0.8) * 0.04
    const s = THREE.MathUtils.lerp(g.scale.x, active ? 1.18 : hovered ? 1.07 : 1, 0.08)
    g.scale.setScalar(s)
  })

  return (
    <group>
      {/* plinth */}
      <mesh position={[0, 0.3, 0]} castShadow receiveShadow material={mat.graphite}>
        <cylinderGeometry args={[0.55, 0.62, 0.6, 48]} />
      </mesh>
      <mesh position={[0, 0.605, 0]} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[0.36, 0.38, 64]} />
        <meshBasicMaterial color="#e9a650" toneMapped={false} />
      </mesh>

      <group ref={group} position={[0, 1.65, 0]}>
        {layout.hubs.map((h, i) => (
          <mesh key={i} position={h} material={mat.amber}>
            <icosahedronGeometry args={[0.055, 1]} />
          </mesh>
        ))}
        <instancedMesh ref={nodes} args={[undefined, undefined, 200]}>
          <sphereGeometry args={[0.024, 10, 8]} />
          <meshBasicMaterial toneMapped={false} />
        </instancedMesh>
        <lineSegments geometry={layout.lineGeo}>
          <lineBasicMaterial color="#e9e2d4" transparent opacity={active ? 0.32 : 0.16} />
        </lineSegments>
        {layout.hubs.map((h, i) => (
          <Label key={i} position={h.clone().multiplyScalar(1.25)} visible={active} className="world-tag">
            <span>{skills[i].category}</span>
          </Label>
        ))}
      </group>
    </group>
  )
}
