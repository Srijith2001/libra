import { type Book, bookSize } from '../lib/books'

export const RING_RADIUS = 48 // inches from you to the shelves
export const SHELF_WIDTH = 20
export const TIER_SPACING = 14
export const COLUMNS = 15
const TIERS = [-3, -2, -1, 0, 1, 2, 3]

export interface Slot { angle: number; tier: number }
export interface PlacedBook { book: Book; x: number; size: ReturnType<typeof bookSize> }
export interface ShelfPlan { slot: Slot; genre: string | null; books: PlacedBook[]; next: boolean }

/** Shelf slots ordered from the one in front of you outward, then up and down. */
export function slotsInFillOrder(): Slot[] {
  const step = 360 / COLUMNS
  const slots: (Slot & { rank: number })[] = []
  for (let c = 0; c < COLUMNS; c++) {
    for (const tier of TIERS) {
      const deg = c * step
      const off = Math.abs(((deg + 180) % 360) - 180)
      slots.push({ angle: (deg * Math.PI) / 180, tier, rank: off / step + Math.abs(tier) * 1.1 + (tier > 0 ? 0.1 : 0) })
    }
  }
  return slots.sort((a, b) => a.rank - b.rank)
}

/** Groups books by genre, packs them onto shelves by real spine width, and marks the next empty shelves. */
export function planShelves(books: Book[]): ShelfPlan[] {
  const byGenre = new Map<string, Book[]>()
  for (const b of books) byGenre.set(b.genre, [...(byGenre.get(b.genre) ?? []), b])
  const slots = slotsInFillOrder()
  const plans: ShelfPlan[] = []
  let s = 0
  const usable = SHELF_WIDTH - 1.5
  for (const [genre, list] of byGenre) {
    let i = 0
    while (i < list.length && s < slots.length) {
      const placed: PlacedBook[] = []
      let x = -SHELF_WIDTH / 2 + 0.75
      while (i < list.length) {
        const size = bookSize(list[i])
        if (x + size.thickness > -SHELF_WIDTH / 2 + usable && placed.length) break
        placed.push({ book: list[i], x: x + size.thickness / 2, size })
        x += size.thickness + 0.04
        i++
      }
      plans.push({ slot: slots[s++], genre, books: placed, next: false })
    }
  }
  for (let k = 0; s < slots.length; k++) plans.push({ slot: slots[s++], genre: null, books: [], next: k < 3 })
  return plans
}
