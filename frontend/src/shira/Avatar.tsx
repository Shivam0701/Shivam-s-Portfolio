import { Environment, Lightformer } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { face } from './faceState'
import { buildHead, EYE, innerPoints, MOUTH_Y, surfaceZ } from './headGeometry'
import { LOOKS, type Look, type LookId } from './looks'

const GLACIER = new THREE.Color('#a9dcf5')
const AMBER = new THREE.Color('#e9a650')

/* Smooth pseudo-noise for organic idle motion. */
const n1 = (t: number, s: number) => Math.sin(t * 0.31 + s) * 0.6 + Math.sin(t * 0.73 + s * 2.1) * 0.3 + Math.sin(t * 1.37 + s * 0.7) * 0.1

function irisTexture([light, mid, dark]: Look['iris']) {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const ctx = c.getContext('2d')!
  const grd = ctx.createRadialGradient(128, 128, 20, 128, 128, 128)
  grd.addColorStop(0, '#02060a')
  grd.addColorStop(0.3, '#02060a')
  grd.addColorStop(0.34, light)
  grd.addColorStop(0.62, mid)
  grd.addColorStop(0.9, dark)
  grd.addColorStop(1, '#000000')
  ctx.fillStyle = grd
  ctx.fillRect(0, 0, 256, 256)
  // radial fibres
  ctx.globalAlpha = 0.35
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * Math.PI * 2
    ctx.strokeStyle = i % 3 ? '#cdeeff' : '#0b2333'
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.moveTo(128 + Math.cos(a) * 46, 128 + Math.sin(a) * 46)
    ctx.lineTo(128 + Math.cos(a) * (100 + (i % 5) * 4), 128 + Math.sin(a) * (100 + (i % 5) * 4))
    ctx.stroke()
  }
  ctx.globalAlpha = 1
  // catch light
  ctx.fillStyle = 'rgba(255,255,255,0.9)'
  ctx.beginPath()
  ctx.ellipse(152, 100, 12, 9, -0.5, 0, Math.PI * 2)
  ctx.fill()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function Eye({ side, eyeRef, lidRef, lowerRef, look }: { side: 1 | -1; eyeRef: React.Ref<THREE.Group>; lidRef: React.Ref<THREE.Mesh>; lowerRef: React.Ref<THREE.Mesh>; look: Look }) {
  const iris = useMemo(() => irisTexture(look.iris), [look])
  const z = surfaceZ(EYE.x, EYE.y) - EYE.r * 0.78
  return (
    <group position={[side * EYE.x, EYE.y, z]}>
      <group ref={eyeRef}>
        <mesh>
          <sphereGeometry args={[EYE.r, 32, 24]} />
          <meshPhysicalMaterial color="#e9f2f7" roughness={0.08} clearcoat={1} clearcoatRoughness={0.05} emissive="#bcd6e4" emissiveIntensity={0.12} />
        </mesh>
        <mesh position={[0, 0, EYE.r * 0.93]}>
          <circleGeometry args={[EYE.r * 0.5, 40]} />
          <meshBasicMaterial map={iris} toneMapped={false} />
        </mesh>
        {/* cornea bulge */}
        <mesh position={[0, 0, EYE.r * 0.55]}>
          <sphereGeometry args={[EYE.r * 0.55, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshPhysicalMaterial transparent opacity={0.25} roughness={0} clearcoat={1} color="#ffffff" />
        </mesh>
      </group>
      {/* upper lid: a cap that rotates down over the eye */}
      <mesh ref={lidRef} rotation-x={-0.35}>
        <sphereGeometry args={[EYE.r * 1.12, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color={look.lid} metalness={look.kind === 'porcelain' ? 0 : 0.35} roughness={look.kind === 'porcelain' ? 0.5 : 0.22} side={THREE.DoubleSide} />
      </mesh>
      {/* lower lid */}
      <mesh ref={lowerRef} rotation-x={0.25}>
        <sphereGeometry args={[EYE.r * 1.1, 32, 8, 0, Math.PI * 2, Math.PI * 0.68, Math.PI * 0.32]} />
        <meshStandardMaterial color={look.lid} metalness={look.kind === 'porcelain' ? 0 : 0.35} roughness={look.kind === 'porcelain' ? 0.5 : 0.22} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}

/** Smooth-shaded copy of a faceted mesh. */
function smoothed(g: THREE.BufferGeometry) {
  const m = mergeVertices(g.clone().deleteAttribute('normal'), 1e-4)
  m.computeVertexNormals()
  return m
}

function bodyMaterial(look: Look, quality: 'high' | 'low') {
  switch (look.kind) {
    case 'metal':
      return <meshPhysicalMaterial color={look.color} metalness={0.85} roughness={0.24} clearcoat={0.6} clearcoatRoughness={0.1} envMapIntensity={2.6} />
    case 'holo':
      return <meshBasicMaterial color={look.color} transparent opacity={0.07} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
    case 'porcelain':
      return <meshPhysicalMaterial color={look.color} roughness={0.42} metalness={0} sheen={0.6} sheenColor="#fff4e8" sheenRoughness={0.5} clearcoat={0.25} clearcoatRoughness={0.4} />
    case 'obsidian':
      return <meshPhysicalMaterial color={look.color} metalness={0.2} roughness={0.08} clearcoat={1} clearcoatRoughness={0.04} flatShading envMapIntensity={1.6} />
    default:
      return quality === 'high' ? (
        <meshPhysicalMaterial
          color={look.color}
          transmission={0.92}
          thickness={1.1}
          roughness={0.14}
          ior={1.45}
          iridescence={0.5}
          iridescenceIOR={1.3}
          clearcoat={1}
          clearcoatRoughness={0.08}
          attenuationColor="#6fa6c4"
          attenuationDistance={2.2}
          flatShading
          side={THREE.FrontSide}
        />
      ) : (
        <meshStandardMaterial color="#9cc7dd" transparent opacity={0.55} roughness={0.15} metalness={0.3} flatShading />
      )
  }
}

/** A thin curve laid on the face surface, centred at (cx, cy): eyebrows and the smile line. */
function surfaceCurve(cx: number, cy: number, half: number, arch: number, radius: number) {
  const z0 = surfaceZ(cx, cy)
  const pts: THREE.Vector3[] = []
  for (let i = 0; i <= 16; i++) {
    const px = -half + (2 * half * i) / 16
    const py = arch * (px / half) ** 2
    pts.push(new THREE.Vector3(px, py, surfaceZ(cx + px, cy + py) - z0))
  }
  return { geo: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, radius, 6, false), z: z0 }
}

function CrystalHead({ quality, look }: { quality: 'high' | 'low'; look: Look }) {
  // Eyebrows sit above each eye with a slight arch; the smile line sits in the lip groove and curves up as she smiles.
  const brow = useMemo(() => [1, -1].map((side) => ({ side, ...surfaceCurve(side * EYE.x, EYE.y + 0.155, 0.105, -0.022, 0.009) })), [])
  const smileLine = useMemo(() => surfaceCurve(0, MOUTH_Y, 0.15, 0.06, 0.009), [])
  const brows = [useRef<THREE.Group>(null), useRef<THREE.Group>(null)]
  const smileRef = useRef<THREE.Mesh>(null)
  const smileMat = useRef<THREE.MeshBasicMaterial>(null)
  const facets = useMemo(() => buildHead(quality === 'high' ? 46 : 34, quality === 'high' ? 36 : 26), [quality])
  const { head, jaw } = useMemo(() => (look.smooth ? { head: smoothed(facets.head), jaw: smoothed(facets.jaw) } : facets), [facets, look.smooth])
  const edges = useMemo(() => new THREE.EdgesGeometry(facets.head, 14), [facets])
  const jawEdges = useMemo(() => new THREE.EdgesGeometry(facets.jaw, 14), [facets])
  const glow = useMemo(() => new THREE.Color(look.glow), [look])
  const coreScale = look.kind === 'glass' || look.kind === 'holo' ? 1 : 0.3
  const lattice = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(innerPoints(quality === 'high' ? 520 : 220), 3))
    return geo
  }, [quality])

  const root = useRef<THREE.Group>(null)
  const headGroup = useRef<THREE.Group>(null)
  const jawGroup = useRef<THREE.Group>(null)
  const eyes = [useRef<THREE.Group>(null), useRef<THREE.Group>(null)]
  const lids = [useRef<THREE.Mesh>(null), useRef<THREE.Mesh>(null)]
  const lowers = [useRef<THREE.Mesh>(null), useRef<THREE.Mesh>(null)]
  const latticeRef = useRef<THREE.Points>(null)
  const latticeMat = useRef<THREE.PointsMaterial>(null)
  const edgeMat = useRef<THREE.LineBasicMaterial>(null)
  const mouthLight = useRef<THREE.PointLight>(null)
  const mouthGlow = useRef<THREE.MeshBasicMaterial>(null)
  const core = useRef<THREE.PointLight>(null)

  const { pointer } = useThree()
  const s = useRef({
    blinkT: 2.5,
    blink: 0,
    blinkDouble: false,
    saccadeT: 1,
    gaze: new THREE.Vector2(),
    gazeTarget: new THREE.Vector2(),
    jaw: 0,
    nod: 0,
    tilt: 0,
    mode: face.mode,
    modeT: 0,
    smile: 0,
    raise: 0,
    furrow: 0,
  })

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime
    const st = s.current
    const mode = face.mode
    if (mode !== st.mode) {
      st.mode = mode
      st.modeT = 0
    }
    st.modeT += dt
    const d = Math.min(dt, 0.05)

    /* ── Blinking: random intervals, occasional double blink, faster while thinking ── */
    st.blinkT -= d
    if (st.blinkT <= 0) {
      st.blink = 1
      st.blinkDouble = Math.random() < 0.18
      st.blinkT = (mode === 'thinking' ? 1.6 : 2.4) + Math.random() * 3.6
    }
    if (st.blink > 0) {
      st.blink -= d * 7.5
      if (st.blink <= 0 && st.blinkDouble) {
        st.blinkDouble = false
        st.blink = 0.9
      }
    }
    const blinkAmt = st.blink > 0 ? Math.sin(Math.max(0, st.blink) * Math.PI) : 0

    /* ── Gaze: follow the visitor while listening/speaking, wander while idle, look up-aside while thinking ── */
    st.saccadeT -= d
    if (mode === 'thinking') {
      if (st.saccadeT <= 0) {
        st.gazeTarget.set(-0.35 + Math.random() * 0.25, 0.32 + Math.random() * 0.12)
        st.saccadeT = 0.6 + Math.random() * 1.1
      }
    } else if (mode === 'listening' || mode === 'speaking') {
      if (st.saccadeT <= 0) {
        st.gazeTarget.set(pointer.x * 0.35 + (Math.random() - 0.5) * 0.06, pointer.y * 0.25 + (Math.random() - 0.5) * 0.05)
        st.saccadeT = 0.4 + Math.random() * 1.4
      }
    } else if (st.saccadeT <= 0) {
      const follow = Math.random() < 0.6
      st.gazeTarget.set(
        follow ? pointer.x * 0.4 : (Math.random() - 0.5) * 0.7,
        follow ? pointer.y * 0.3 : (Math.random() - 0.5) * 0.35,
      )
      st.saccadeT = 0.8 + Math.random() * 2.6
    }
    // saccades are fast
    st.gaze.lerp(st.gazeTarget, 1 - Math.pow(0.0001, d))

    eyes.forEach((e) => {
      if (!e.current) return
      e.current.rotation.y = st.gaze.x * 0.55
      e.current.rotation.x = -st.gaze.y * 0.45
    })
    const widen = mode === 'listening' ? 0.18 + face.inputLevel * 0.1 : mode === 'thinking' ? -0.05 : 0
    const lookUp = st.gaze.y * 0.35
    lids.forEach((l) => {
      if (!l.current) return
      const open = -0.38 - widen - lookUp * 0.6
      l.current.rotation.x = THREE.MathUtils.lerp(open, 1.45, blinkAmt)
    })
    /* ── Expressions: smile (greetings, thanks, light warmth while talking) and eyebrows ── */
    const smiling = performance.now() < face.smileUntil
    const smileTarget = smiling ? 1 : mode === 'speaking' ? 0.22 : mode === 'listening' ? 0.18 : mode === 'idle' ? 0.12 : 0
    st.smile = THREE.MathUtils.lerp(st.smile, smileTarget, 0.06)
    face.browPulse = Math.max(0, face.browPulse - d * 1.1)
    const raiseTarget = Math.min(1, face.browPulse + (mode === 'listening' ? 0.55 + face.inputLevel * 0.3 : 0) + face.emphasis * 0.6 + st.smile * 0.25)
    st.raise = THREE.MathUtils.lerp(st.raise, raiseTarget, 0.12)
    st.furrow = THREE.MathUtils.lerp(st.furrow, mode === 'thinking' ? 1 : 0, 0.06)
    brows.forEach((b, i) => {
      if (!b.current) return
      const side = i === 0 ? 1 : -1
      b.current.position.y = EYE.y + 0.155 + st.raise * 0.035 - st.furrow * 0.02 - blinkAmt * 0.006
      // furrow pulls the inner ends down and together; a raise lifts the inner ends a touch (curious look)
      b.current.rotation.z = side * (st.furrow * 0.32 - st.raise * 0.08)
      b.current.position.x = side * (EYE.x - st.furrow * 0.012)
    })
    if (smileRef.current) smileRef.current.scale.set(1 + st.smile * 0.12, 0.1 + st.smile * 1.1, 1)
    if (smileMat.current) smileMat.current.opacity = 0.3 + st.smile * 0.65

    lowers.forEach((l) => {
      if (!l.current) return
      // lower lids rise when smiling: the "smiling eyes" squint
      l.current.rotation.x = 0.25 - blinkAmt * 0.18 + (mode === 'speaking' ? -0.04 : 0) - st.smile * 0.2
    })

    /* ── Jaw: driven by speech visemes; a hint of movement while thinking ── */
    const jawTarget = mode === 'speaking' ? face.mouthOpen : 0
    st.jaw = THREE.MathUtils.lerp(st.jaw, jawTarget, 0.45)
    if (jawGroup.current) {
      jawGroup.current.rotation.x = st.jaw * 0.2
      jawGroup.current.scale.x = 1 + face.mouthWide * 0.035 * (mode === 'speaking' ? 1 : 0) + st.smile * 0.015
      jawGroup.current.position.z = -face.mouthWide * 0.008
    }
    if (mouthLight.current) mouthLight.current.intensity = 0.15 + st.jaw * 2.4
    if (mouthGlow.current) mouthGlow.current.opacity = 0.15 + st.jaw * 0.85

    /* ── Head: breathing, idle sway, listening tilt, thinking tilt, speaking emphasis nods ── */
    face.emphasis = Math.max(0, face.emphasis - d * 2.2)
    const nodTarget = mode === 'speaking' ? Math.sin(t * 3.1) * 0.02 * (0.4 + face.mouthOpen) + face.emphasis * 0.05 : mode === 'listening' ? Math.sin(t * 1.4) * 0.015 : 0
    st.nod = THREE.MathUtils.lerp(st.nod, nodTarget, 0.1)
    const tiltTarget = mode === 'listening' ? 0.09 : mode === 'thinking' ? -0.07 : 0
    st.tilt = THREE.MathUtils.lerp(st.tilt, tiltTarget, 0.04)
    if (headGroup.current) {
      headGroup.current.rotation.y = n1(t, 1.3) * 0.09 + st.gaze.x * 0.18
      headGroup.current.rotation.x = n1(t, 4.1) * 0.035 - st.gaze.y * 0.1 + st.nod + (mode === 'thinking' ? -0.06 : 0)
      headGroup.current.rotation.z = n1(t, 7.7) * 0.025 + st.tilt
    }
    if (root.current) {
      const breath = Math.sin(t * 1.15) * 0.5 + 0.5
      root.current.position.y = breath * 0.012
      root.current.scale.set(1, 1 + breath * 0.004, 1)
    }

    /* ── Inner lattice: the "thought" activity ── */
    if (latticeRef.current) latticeRef.current.rotation.y += d * (mode === 'thinking' ? 1.1 : mode === 'speaking' ? 0.35 : 0.08)
    if (latticeMat.current) {
      const target = mode === 'thinking' ? 0.95 : mode === 'speaking' ? 0.55 + face.mouthOpen * 0.3 : mode === 'listening' ? 0.45 + face.inputLevel * 0.5 : 0.28
      latticeMat.current.opacity = THREE.MathUtils.lerp(latticeMat.current.opacity, Math.min(1, look.lattice * target) * (0.85 + Math.sin(t * 6) * 0.15 * (mode === 'thinking' ? 1 : 0)), 0.08)
      latticeMat.current.color.lerp(mode === 'thinking' ? (look.kind === 'obsidian' ? GLACIER : AMBER) : glow, 0.04)
    }
    if (edgeMat.current) edgeMat.current.opacity = THREE.MathUtils.lerp(edgeMat.current.opacity, Math.min(1, (mode === 'idle' ? 0.14 : 0.26) * look.edges), 0.05)
    if (core.current) core.current.intensity = THREE.MathUtils.lerp(core.current.intensity, (mode === 'thinking' ? 2.6 : mode === 'listening' ? 1.4 + face.inputLevel * 2 : 1.0) * coreScale, 0.06)
  })

  const crystal = bodyMaterial(look, quality)
  const edgeOpacity = Math.min(1, 0.14 * look.edges)

  return (
    <group ref={root}>
      {/* shoulders and neck */}
      <mesh position={[0, -1.78, -0.15]} scale={[1.75, 0.5, 0.78]}>
        <sphereGeometry args={[1, 32, 16]} />
        {crystal}
      </mesh>
      <mesh position={[0, -1.18, -0.12]}>
        <cylinderGeometry args={[0.27, 0.36, 0.75, 20, 1, true]} />
        {crystal}
      </mesh>

      <group ref={headGroup} position={[0, 0, 0]}>
        <mesh geometry={head}>{crystal}</mesh>
        {look.edges > 0 && (
          <lineSegments geometry={edges}>
            <lineBasicMaterial ref={edgeMat} color={look.edgeColor} transparent opacity={edgeOpacity} depthWrite={false} toneMapped={false} />
          </lineSegments>
        )}

        {/* jaw hinges just in front of the ears */}
        <group position={[0, -0.18, -0.12]}>
          <group ref={jawGroup}>
            <group position={[0, 0.18, 0.12]}>
              <mesh geometry={jaw}>{crystal}</mesh>
              {look.edges > 0 && (
                <lineSegments geometry={jawEdges}>
                  <lineBasicMaterial color={look.edgeColor} transparent opacity={edgeOpacity} depthWrite={false} toneMapped={false} />
                </lineSegments>
              )}
            </group>
          </group>
        </group>

        {/* mouth cavity glow — visible as the jaw opens */}
        <mesh position={[0, MOUTH_Y - 0.02, 0.62]} scale={[1, 0.45, 0.5]}>
          <sphereGeometry args={[0.13, 20, 12]} />
          <meshBasicMaterial ref={mouthGlow} color={look.glow} transparent opacity={0.15} toneMapped={false} depthWrite={false} />
        </mesh>
        <pointLight ref={mouthLight} position={[0, MOUTH_Y, 0.55]} color={look.glow} intensity={0.2} distance={0.9} />

        {brow.map((b, i) => (
          <group key={b.side} ref={brows[i]} position={[b.side * EYE.x, EYE.y + 0.155, b.z + 0.012]}>
            <mesh geometry={b.geo}>
              <meshBasicMaterial color={look.edgeColor} transparent opacity={0.85} toneMapped={false} />
            </mesh>
          </group>
        ))}
        <group position={[0, MOUTH_Y + 0.004, smileLine.z + 0.012]}>
          <mesh ref={smileRef} geometry={smileLine.geo}>
            <meshBasicMaterial ref={smileMat} color={look.edgeColor} transparent opacity={0.2} toneMapped={false} depthWrite={false} />
          </mesh>
        </group>

        <Eye side={1} eyeRef={eyes[0]} lidRef={lids[0]} lowerRef={lowers[0]} look={look} />
        <Eye side={-1} eyeRef={eyes[1]} lidRef={lids[1]} lowerRef={lowers[1]} look={look} />

        {look.lattice > 0 && (
          <points ref={latticeRef} geometry={lattice}>
            <pointsMaterial ref={latticeMat} color={look.glow} size={0.022} sizeAttenuation transparent opacity={0.3} depthWrite={false} toneMapped={false} />
          </points>
        )}
        <pointLight ref={core} position={[0, 0.25, -0.05]} color={look.glow} intensity={look.kind === 'glass' || look.kind === 'holo' ? 1 : 0.3} distance={2.4} />
      </group>
    </group>
  )
}

function Rig() {
  const { camera, size } = useThree()
  useEffect(() => {
    const narrow = size.width / size.height < 0.8
    camera.position.set(0, narrow ? -0.2 : -0.12, narrow ? 5.8 : 4.7)
    camera.lookAt(0, narrow ? -0.3 : -0.22, 0)
  }, [camera, size])
  return null
}

export default function Avatar({ quality, look = 'crystal' }: { quality: 'high' | 'low'; look?: LookId }) {
  return (
    <Canvas
      className="shira-canvas"
      dpr={quality === 'high' ? [1, 1.75] : [0.8, 1]}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      camera={{ fov: 30, near: 0.1, far: 30, position: [0, 0, 3.7] }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping
        gl.toneMappingExposure = 1.1
      }}
    >
      <Rig />
      <ambientLight intensity={0.15} />
      <spotLight position={[2.5, 3, 3.5]} angle={0.5} penumbra={1} intensity={30} color="#f3ead8" />
      <pointLight position={[-2.6, 0.4, -1.2]} intensity={9} color="#a9dcf5" />
      <pointLight position={[2.4, -0.6, -1.4]} intensity={4} color="#e9a650" />
      <Environment resolution={quality === 'high' ? 256 : 64} frames={1}>
        <Lightformer form="rect" intensity={2.4} color="#f2ead9" position={[0, 3, 3]} scale={[4, 1, 1]} />
        <Lightformer form="rect" intensity={1.6} color="#a9dcf5" position={[-4, 0.5, 0]} rotation-y={Math.PI / 2} scale={[3, 2.5, 1]} />
        <Lightformer form="rect" intensity={0.9} color="#e9a650" position={[4, -0.5, -0.5]} rotation-y={-Math.PI / 2} scale={[3, 1, 1]} />
        <Lightformer form="ring" intensity={1.2} color="#ffffff" position={[0, 0, -4]} scale={2.5} />
      </Environment>
      <CrystalHead quality={quality} look={LOOKS[look] ?? LOOKS.crystal} />
    </Canvas>
  )
}
