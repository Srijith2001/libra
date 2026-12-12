import { OrbitControls, Text } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { type RefObject, Suspense, useEffect, useMemo, useRef } from 'react'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import * as THREE from 'three'
import labelFont from '@fontsource/inter/files/inter-latin-600-normal.woff?url'
import type { Book } from '../lib/books'
import { spineTexture } from '../lib/spineTexture'
import { type Arrangement, COLUMNS, type PlacedBook, planShelves, RING_RADIUS, SHELF_WIDTH, type ShelfPlan, TIER_SPACING } from './layout'

// Lambert materials: lit like paper and cloth, and much cheaper than PBR on phones.
const PAGE = new THREE.MeshLambertMaterial({ color: '#EDE3CF' })
const WOOD = new THREE.MeshLambertMaterial({ color: '#5A3E29' })
const GLOW = new THREE.MeshBasicMaterial({ color: '#F2C27A' })
const GHOST = new THREE.MeshBasicMaterial({ color: '#F2C27A', transparent: true, opacity: 0.12 })
const GHOST_NEXT = new THREE.MeshBasicMaterial({ color: '#F2C27A', transparent: true, opacity: 0.45 })
const THREAD = new THREE.MeshBasicMaterial({ color: '#F2C27A', transparent: true, opacity: 0.12 })
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1)
const SHELF_BOX = new THREE.BoxGeometry(SHELF_WIDTH, 0.9, 7)
const GLOW_BOX = new THREE.BoxGeometry(SHELF_WIDTH - 0.4, 0.08, 0.08)
const GHOST_BOX = new THREE.BoxGeometry(SHELF_WIDTH, 0.06, 0.06)

const materialCache = new Map<string, THREE.Material[]>()
function bookMaterials(book: Book) {
  const key = [book.id, book.format, book.spineColor, book.textColor, book.title, book.author, book.pages].join('|')
  let m = materialCache.get(key)
  if (!m) {
    const cover = new THREE.MeshLambertMaterial({ color: book.spineColor, emissive: '#E9A84B', emissiveIntensity: 0 })
    const spine = new THREE.MeshLambertMaterial({ map: spineTexture(book), emissive: '#E9A84B', emissiveIntensity: 0 })
    // Box faces: +x, -x, +y (top), -y, +z (spine, facing you), -z (fore-edge)
    m = [cover, cover, PAGE, PAGE, spine, PAGE]
    materialCache.set(key, m)
  }
  return m
}

/** Runs only for highlighted books: pulls the chosen one out of the shelf and makes matches glow. */
function Pulse({ mesh, mats, baseZ, pulled }: { mesh: RefObject<THREE.Mesh | null>; mats: THREE.Material[]; baseZ: number; pulled: boolean }) {
  const invalidate = useThree((st) => st.invalidate)
  const lit = [mats[0], mats[4]] as THREE.MeshLambertMaterial[]
  useEffect(() => () => {
    if (mesh.current) mesh.current.position.z = baseZ
    for (const m of lit) m.emissiveIntensity = 0
    invalidate()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useFrame((_, dt) => {
    const m = mesh.current
    if (!m) return
    const goal = baseZ + (pulled ? 2.2 : 0)
    m.position.z += (goal - m.position.z) * Math.min(1, dt * 8)
    const glow = (pulled ? 0.55 : 0.4) + 0.3 * Math.sin(performance.now() / 240)
    for (const mat of lit) mat.emissiveIntensity = glow
    invalidate()
  })
  return null
}

function BookMesh({ placed, onSelect, selected, matched }: { placed: PlacedBook; onSelect: (b: Book) => void; selected: boolean; matched: boolean }) {
  const { book, x, size } = placed
  const ref = useRef<THREE.Mesh>(null)
  const baseZ = -size.depth / 2 + 3.4
  const mats = bookMaterials(book)
  return (
    <>
      <mesh
        ref={ref}
        geometry={UNIT_BOX}
        scale={[size.thickness, size.height, size.depth]}
        position={[x, size.height / 2 + 0.45, baseZ]}
        material={mats}
        onClick={(e) => { e.stopPropagation(); onSelect(book) }}
      />
      {(selected || matched) && <Pulse mesh={ref} mats={mats} baseZ={baseZ} pulled={selected} />}
    </>
  )
}

function Shelf({ plan, onSelect, selectedId, matches }: { plan: ShelfPlan; onSelect: (b: Book) => void; selectedId?: string; matches?: Set<string> }) {
  const filled = plan.books.length > 0
  return (
    <group rotation={[0, plan.slot.angle, 0]}>
      <group position={[0, plan.slot.tier * TIER_SPACING, -RING_RADIUS]}>
        {filled ? (
          <>
            <mesh material={WOOD} geometry={SHELF_BOX} />
            <mesh material={GLOW} geometry={GLOW_BOX} position={[0, -0.5, 3.4]} />
            {plan.books.map((p) => (
              <BookMesh key={p.book.id} placed={p} onSelect={onSelect} selected={p.book.id === selectedId} matched={!!matches?.has(p.book.id)} />
            ))}
          </>
        ) : (
          <mesh material={plan.next ? GHOST_NEXT : GHOST} geometry={GHOST_BOX} position={[0, 0, 3.4]} />
        )}
        {(plan.genre || plan.next) && (
          <Suspense fallback={null}>
            <Text font={labelFont} position={[0, -1.6, 3.5]} fontSize={0.75} letterSpacing={0.18} color="#F2C27A" anchorX="center" anchorY="middle" fillOpacity={filled ? 1 : 0.6}>
              {(plan.genre ?? 'Next').toUpperCase()}
            </Text>
          </Suspense>
        )}
      </group>
    </group>
  )
}

const MIN_FOV = 28
const MAX_FOV = 80

/** Scroll or pinch to zoom: changes the lens, so you stay at the centre. */
function LensZoom({ fovRef }: { fovRef: RefObject<number> }) {
  const { gl, invalidate } = useThree()
  useEffect(() => {
    const el = gl.domElement
    const clamp = (v: number) => Math.min(MAX_FOV, Math.max(MIN_FOV, v))
    const onWheel = (e: WheelEvent) => { e.preventDefault(); fovRef.current = clamp(fovRef.current * Math.exp(e.deltaY * 0.0012)); invalidate() }
    const touches = new Map<number, { x: number; y: number }>()
    let startDist = 0, startFov = 0
    const dist = () => { const [a, b] = [...touches.values()]; return Math.hypot(a.x - b.x, a.y - b.y) }
    const down = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (touches.size === 2) { startDist = dist(); startFov = fovRef.current }
    }
    const move = (e: PointerEvent) => {
      if (!touches.has(e.pointerId)) return
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (touches.size === 2 && startDist > 0) { fovRef.current = clamp(startFov * (startDist / dist())); invalidate() }
    }
    const up = (e: PointerEvent) => { touches.delete(e.pointerId); if (touches.size < 2) startDist = 0 }
    el.addEventListener('wheel', onWheel, { passive: false })
    el.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
  }, [gl, fovRef, invalidate])
  return null
}

const POLAR_MIN = Math.PI * 0.2
const POLAR_MAX = Math.PI * 0.8

/** Turns you smoothly towards a shelf (when you pick a book or a new one lands), and eases the lens. */
export interface CameraApi { turn: (dAz: number, dPolar: number) => void; zoom: (factor: number) => void; recenter: () => void }

function CameraRig({ controls, focus, fovRef, apiRef }: {
  controls: RefObject<OrbitControlsImpl | null>
  focus: { angle: number; tier: number; key: number; zoom: boolean } | null
  fovRef: RefObject<number>
  apiRef?: RefObject<CameraApi | null>
}) {
  const { camera, invalidate } = useThree()
  const goal = useRef<{ az: number; polar: number } | null>(null)
  useEffect(() => {
    if (!focus) return
    const y = focus.tier * TIER_SPACING + 4
    const polar = Math.min(POLAR_MAX, Math.max(POLAR_MIN, Math.acos(-y / Math.hypot(y, RING_RADIUS))))
    goal.current = { az: focus.angle, polar }
    if (focus.zoom) fovRef.current = 30 // close enough to read the spines on that rack
    invalidate()
  }, [focus, fovRef, invalidate])
  useEffect(() => {
    // Grabbing the view yourself cancels any turn in progress.
    const c = controls.current
    const stop = () => { goal.current = null }
    c?.addEventListener('start', stop)
    return () => c?.removeEventListener('start', stop)
  }, [controls])
  useEffect(() => {
    if (!apiRef) return
    const clampFov = (v: number) => Math.min(MAX_FOV, Math.max(MIN_FOV, v))
    apiRef.current = {
      turn: (dAz, dPolar) => {
        const c = controls.current
        if (!c) return
        const base = goal.current ?? { az: c.getAzimuthalAngle(), polar: c.getPolarAngle() }
        goal.current = { az: base.az + dAz, polar: Math.min(POLAR_MAX, Math.max(POLAR_MIN, base.polar + dPolar)) }
        invalidate()
      },
      zoom: (f) => { fovRef.current = clampFov(fovRef.current * f); invalidate() },
      recenter: () => { goal.current = { az: 0, polar: Math.PI / 2 }; fovRef.current = 62; invalidate() },
    }
    return () => { apiRef.current = null }
  }, [apiRef, controls, fovRef, invalidate])
  useFrame((_, dt) => {
    const cam = camera as THREE.PerspectiveCamera
    if (Math.abs(cam.fov - fovRef.current) > 0.01) {
      cam.fov += (fovRef.current - cam.fov) * Math.min(1, dt * 10)
      cam.updateProjectionMatrix()
      invalidate()
    }
    const c = controls.current
    const g = goal.current
    if (!c || !g) return
    const k = Math.min(1, dt * 4)
    let dAz = g.az - c.getAzimuthalAngle()
    dAz = Math.atan2(Math.sin(dAz), Math.cos(dAz))
    const dPolar = g.polar - c.getPolarAngle()
    c.setAzimuthalAngle(c.getAzimuthalAngle() + dAz * k)
    c.setPolarAngle(c.getPolarAngle() + dPolar * k)
    if (Math.abs(dAz) < 0.002 && Math.abs(dPolar) < 0.002) goal.current = null
    invalidate()
  })
  return null
}

export interface SceneProps {
  books: Book[]
  arrangement: Arrangement
  selectedId?: string
  focusId?: { id: string; key: number; zoom?: boolean } | null
  /** Books matching the current search: they glow. */
  matches?: Set<string>
  apiRef?: RefObject<CameraApi | null>
  onSelect: (b: Book) => void
  onMiss?: () => void
}

export default function LibraryScene({ books, arrangement, selectedId, focusId, matches, onSelect, onMiss, apiRef }: SceneProps) {
  const plans = useMemo(() => planShelves(books, arrangement), [books, arrangement])
  const controls = useRef<OrbitControlsImpl | null>(null)
  const fovRef = useRef(62)
  const focus = useMemo(() => {
    if (!focusId) return null
    const plan = plans.find((p) => p.books.some((b) => b.book.id === focusId.id))
    if (!plan) return null
    // Aim at the book itself, not the middle of its shelf.
    const x = plan.books.find((b) => b.book.id === focusId.id)!.x
    const a = plan.slot.angle
    const wx = x * Math.cos(a) - RING_RADIUS * Math.sin(a)
    const wz = -x * Math.sin(a) - RING_RADIUS * Math.cos(a)
    return { angle: Math.atan2(-wx, -wz), tier: plan.slot.tier, key: focusId.key, zoom: !!focusId.zoom }
  }, [focusId, plans])
  return (
    <Canvas
      frameloop="demand" // draws only while something moves: smoother and easier on the battery
      camera={{ position: [0, 0, 0.1], fov: 62, near: 0.05, far: 300 }}
      dpr={[1, 1.75]}
      gl={{ powerPreference: 'high-performance', antialias: true }}
      onPointerMissed={onMiss}
    >
      <color attach="background" args={['#05070C']} />
      <fog attach="fog" args={['#05070C', 45, 120]} />
      <ambientLight intensity={0.35} />
      <hemisphereLight args={['#FFE3B8', '#05070C', 0.5]} />
      <pointLight position={[0, 0, 0]} intensity={900} distance={140} color="#FFD49A" />
      {plans.map((p, i) => <Shelf key={i} plan={p} onSelect={onSelect} selectedId={selectedId} matches={matches} />)}
      {Array.from({ length: COLUMNS }, (_, c) => (
        <group key={c} rotation={[0, ((c + 0.5) * 2 * Math.PI) / COLUMNS, 0]}>
          <mesh material={THREAD} position={[0, 0, -RING_RADIUS - 1]}>
            <boxGeometry args={[0.04, TIER_SPACING * 8, 0.04]} />
          </mesh>
        </group>
      ))}
      <OrbitControls ref={controls} target={[0, 0, 0]} enableZoom={false} enablePan={false} rotateSpeed={-0.35} minPolarAngle={POLAR_MIN} maxPolarAngle={POLAR_MAX} enableDamping dampingFactor={0.09} />
      <LensZoom fovRef={fovRef} />
      <CameraRig controls={controls} focus={focus} fovRef={fovRef} apiRef={apiRef} />
    </Canvas>
  )
}
