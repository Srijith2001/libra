import { OrbitControls, Text } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { Suspense, useMemo } from 'react'
import * as THREE from 'three'
import labelFont from '@fontsource/inter/files/inter-latin-600-normal.woff?url'
import type { Book } from '../lib/books'
import { spineTexture } from '../lib/spineTexture'
import { COLUMNS, type PlacedBook, planShelves, RING_RADIUS, SHELF_WIDTH, type ShelfPlan, TIER_SPACING } from './layout'

const PAGE = new THREE.MeshStandardMaterial({ color: '#EDE3CF', roughness: 0.9 })
const WOOD = new THREE.MeshStandardMaterial({ color: '#5A3E29', roughness: 0.6 })
const GLOW = new THREE.MeshStandardMaterial({ color: '#F2C27A', emissive: '#E9A84B', emissiveIntensity: 2.2 })
const GHOST = new THREE.MeshBasicMaterial({ color: '#F2C27A', transparent: true, opacity: 0.12 })
const GHOST_NEXT = new THREE.MeshBasicMaterial({ color: '#F2C27A', transparent: true, opacity: 0.45 })
const THREAD = new THREE.MeshBasicMaterial({ color: '#F2C27A', transparent: true, opacity: 0.12 })

function BookMesh({ placed, onSelect }: { placed: PlacedBook; onSelect: (b: Book) => void }) {
  const { book, x, size } = placed
  const materials = useMemo(() => {
    const cover = new THREE.MeshStandardMaterial({ color: book.spineColor, roughness: book.format === 'cloth' ? 0.95 : 0.45 })
    const spine = new THREE.MeshStandardMaterial({ map: spineTexture(book), roughness: book.format === 'cloth' ? 0.95 : 0.45 })
    // Box faces: +x, -x, +y (top), -y, +z (spine, facing you), -z (fore-edge)
    return [cover, cover, PAGE, PAGE, spine, PAGE]
  }, [book])
  return (
    <mesh
      position={[x, size.height / 2 + 0.45, -size.depth / 2 + 3.4]}
      material={materials}
      onClick={(e) => { e.stopPropagation(); onSelect(book) }}
    >
      <boxGeometry args={[size.thickness, size.height, size.depth]} />
    </mesh>
  )
}

function Shelf({ plan, onSelect }: { plan: ShelfPlan; onSelect: (b: Book) => void }) {
  const filled = plan.books.length > 0
  return (
    <group rotation={[0, plan.slot.angle, 0]}>
      <group position={[0, plan.slot.tier * TIER_SPACING, -RING_RADIUS]}>
        {filled ? (
          <>
            <mesh material={WOOD}>
              <boxGeometry args={[SHELF_WIDTH, 0.9, 7]} />
            </mesh>
            <mesh material={GLOW} position={[0, -0.5, 3.4]}>
              <boxGeometry args={[SHELF_WIDTH - 0.4, 0.08, 0.08]} />
            </mesh>
            {plan.books.map((p) => <BookMesh key={p.book.id} placed={p} onSelect={onSelect} />)}
          </>
        ) : (
          <mesh material={plan.next ? GHOST_NEXT : GHOST} position={[0, 0, 3.4]}>
            <boxGeometry args={[SHELF_WIDTH, 0.06, 0.06]} />
          </mesh>
        )}
        {(filled || plan.next) && (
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

export function LibraryScene({ books, onSelect }: { books: Book[]; onSelect: (b: Book) => void }) {
  const plans = useMemo(() => planShelves(books), [books])
  return (
    <Canvas camera={{ position: [0, 0, 0.1], fov: 62, near: 0.05, far: 300 }} dpr={[1, 2]}>
      <color attach="background" args={['#05070C']} />
      <fog attach="fog" args={['#05070C', 45, 120]} />
      <ambientLight intensity={0.35} />
      <hemisphereLight args={['#FFE3B8', '#05070C', 0.5]} />
      <pointLight position={[0, 0, 0]} intensity={900} distance={140} color="#FFD49A" />
      {plans.map((p, i) => <Shelf key={i} plan={p} onSelect={onSelect} />)}
      {Array.from({ length: COLUMNS }, (_, c) => (
        <group key={c} rotation={[0, ((c + 0.5) * 2 * Math.PI) / COLUMNS, 0]}>
          <mesh material={THREAD} position={[0, 0, -RING_RADIUS - 1]}>
            <boxGeometry args={[0.04, TIER_SPACING * 8, 0.04]} />
          </mesh>
        </group>
      ))}
      <OrbitControls target={[0, 0, 0]} enableZoom={false} enablePan={false} rotateSpeed={-0.35} minPolarAngle={Math.PI * 0.22} maxPolarAngle={Math.PI * 0.78} enableDamping />
    </Canvas>
  )
}
