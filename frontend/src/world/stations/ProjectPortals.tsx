import { Label } from '../Label'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useAppStore } from '../../store/useAppStore'
import { mat } from '../materials'

const portalVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

// Layered value noise flowing upward — reads as depth behind the frame, not as a glowing card.
const portalFragment = /* glsl */ `
  uniform float uTime;
  uniform float uHover;
  uniform vec3 uTint;
  uniform float uSeed;
  varying vec2 vUv;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0.0; float a = 0.5;
    for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
    return v;
  }
  void main() {
    vec2 uv = vUv;
    vec2 p = vec2(uv.x * 2.2, uv.y * 4.0 - uTime * 0.18) + uSeed;
    float n = fbm(p + fbm(p * 1.7 + uTime * 0.05));
    float threads = smoothstep(0.62, 0.66, n) * 0.9;
    float depth = smoothstep(0.0, 1.0, 1.0 - abs(uv.x - 0.5) * 2.0);
    vec3 base = mix(vec3(0.015, 0.016, 0.02), uTint * 0.22, n * depth);
    vec3 col = base + uTint * threads * (0.35 + uHover * 0.9);
    float vignette = smoothstep(0.0, 0.18, uv.y) * smoothstep(1.0, 0.82, uv.y);
    gl_FragColor = vec4(col * (0.6 + 0.4 * vignette), 1.0);
  }
`

const TINTS = ['#e9a650', '#a9dcf5', '#d7c3a3', '#8fcf9a', '#c9a0dc', '#e08b6f']

function Portal({
  index,
  total,
  title,
  projectId,
  stationActive,
  selected,
}: {
  index: number
  total: number
  title: string
  projectId: string
  stationActive: boolean
  selected: boolean
}) {
  const openStation = useAppStore((s) => s.openStation)
  const setProject = useAppStore((s) => s.setProject)
  const group = useRef<THREE.Group>(null)
  const hoverRef = useRef(0)
  const isHover = useRef(false)

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uHover: { value: 0 },
      uTint: { value: new THREE.Color(TINTS[index % TINTS.length]) },
      uSeed: { value: index * 3.7 },
    }),
    [index],
  )

  // Fan the portals on a shallow arc.
  const spread = Math.min(1.2, 0.22 * total)
  const t = total === 1 ? 0 : index / (total - 1) - 0.5
  const angle = t * spread
  const x = Math.sin(angle) * 3.0
  const z = -Math.cos(angle) * 3.0 + 3.0
  const tall = index % 2 === 0

  useFrame((state, delta) => {
    uniforms.uTime.value += delta
    const target = isHover.current || selected ? 1 : 0
    hoverRef.current = THREE.MathUtils.lerp(hoverRef.current, target, 0.1)
    uniforms.uHover.value = hoverRef.current
    if (group.current) {
      group.current.position.y = hoverRef.current * 0.08 + Math.sin(state.clock.elapsedTime * 0.7 + index) * 0.015
    }
  })

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (stationActive) setProject(projectId)
    else openStation('projects', projectId)
  }

  const h = tall ? 1.75 : 1.5
  const w = 0.52

  return (
    <group position={[x, 0, z]} rotation={[0, -angle, 0]}>
      <group
        ref={group}
        onClick={onClick}
        onPointerOver={(e) => {
          e.stopPropagation()
          isHover.current = true
          document.body.style.cursor = 'pointer'
        }}
        onPointerOut={() => {
          isHover.current = false
        }}
      >
        {/* frame */}
        <mesh position={[-w / 2 - 0.02, h / 2 + 0.05, 0]} castShadow material={mat.steel}>
          <boxGeometry args={[0.04, h, 0.08]} />
        </mesh>
        <mesh position={[w / 2 + 0.02, h / 2 + 0.05, 0]} castShadow material={mat.steel}>
          <boxGeometry args={[0.04, h, 0.08]} />
        </mesh>
        <mesh position={[0, h + 0.07, 0]} castShadow material={mat.steel}>
          <boxGeometry args={[w + 0.08, 0.04, 0.08]} />
        </mesh>
        <mesh position={[0, 0.03, 0]} receiveShadow material={mat.graphite}>
          <boxGeometry args={[w + 0.2, 0.06, 0.3]} />
        </mesh>
        <mesh position={[0, h / 2 + 0.05, 0]}>
          <planeGeometry args={[w, h]} />
          <shaderMaterial vertexShader={portalVertex} fragmentShader={portalFragment} uniforms={uniforms} />
        </mesh>
        <Label position={[0, h + 0.3, 0]} visible={stationActive} className="world-tag">
          <button type="button" tabIndex={stationActive ? 0 : -1} className={selected ? 'is-selected' : ''} onClick={() => setProject(projectId)}>
            {title}
          </button>
        </Label>
      </group>
    </group>
  )
}

/** Projects — a fan of portals, one per project; each opens that project directly. */
export function ProjectPortals({ active }: { active: boolean; hovered: boolean }) {
  const projects = useAppStore((s) => s.content.projects)
  const projectId = useAppStore((s) => s.projectId)
  return (
    <group position={[0, 0, -0.8]}>
      {projects.map((p, i) => (
        <Portal
          key={p.id}
          index={i}
          total={projects.length}
          title={p.title}
          projectId={p.id}
          stationActive={active}
          selected={active && projectId === p.id}
        />
      ))}
    </group>
  )
}
