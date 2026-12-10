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

export type GroupBy = 'genre' | 'author' | 'status' | 'format' | 'none'
export type SortBy = 'custom' | 'author' | 'title' | 'year' | 'added' | 'height' | 'colour'
export interface Arrangement { groupBy: GroupBy; sortBy: SortBy }
export const DEFAULT_ARRANGEMENT: Arrangement = { groupBy: 'genre', sortBy: 'custom' }

const STATUS_LABEL = { unread: 'To read', reading: 'Reading', read: 'Read' } as const
const FORMAT_GROUP = { hardcover: 'Hardcovers', cloth: 'Clothbound', paperback: 'Paperbacks', 'mass-market': 'Pocket books' } as const
const surname = (a: string) => (a.split(',')[0].trim().split(/\s+/).pop() ?? '').toLowerCase()

function groupKey(b: Book, by: GroupBy): string {
  switch (by) {
    case 'genre': return b.genre || 'Unsorted'
    case 'author': {
      const s = surname(b.author)
      return s ? s[0].toUpperCase() : '#'
    }
    case 'status': return STATUS_LABEL[b.status ?? 'unread']
    case 'format': return FORMAT_GROUP[b.format]
    default: return 'Library'
  }
}

function hue(hex: string) {
  const n = parseInt(hex.slice(1), 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255)
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min
  if (d < 0.08) return 400 + (1 - max) * 100 // greys and creams go to the end, light to dark
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return ((h * 60) + 360) % 360
}

function comparator(by: SortBy): (a: Book, b: Book) => number {
  const added = (a: Book, b: Book) => (a.createdAt ?? 0) - (b.createdAt ?? 0)
  switch (by) {
    case 'author': return (a, b) => surname(a.author).localeCompare(surname(b.author)) || (a.year ?? 0) - (b.year ?? 0) || a.title.localeCompare(b.title)
    case 'title': return (a, b) => a.title.replace(/^(the|a|an) /i, '').localeCompare(b.title.replace(/^(the|a|an) /i, ''))
    case 'year': return (a, b) => (a.year ?? 9999) - (b.year ?? 9999) || added(a, b)
    case 'added': return added
    case 'height': return (a, b) => bookSize(b).height - bookSize(a).height || added(a, b)
    case 'colour': return (a, b) => hue(a.spineColor) - hue(b.spineColor)
    default: return (a, b) => (a.order ?? Infinity) - (b.order ?? Infinity) || added(a, b)
  }
}

/** Books in their shelf order, group by group. */
export function arrangeBooks(books: Book[], arr: Arrangement): [string, Book[]][] {
  const groups = new Map<string, Book[]>()
  for (const b of books) {
    const k = groupKey(b, arr.groupBy)
    groups.set(k, [...(groups.get(k) ?? []), b])
  }
  const cmp = comparator(arr.sortBy)
  const keys = [...groups.keys()]
  if (arr.groupBy === 'author' || arr.groupBy === 'genre') keys.sort((a, b) => (a === 'Unsorted' ? 1 : b === 'Unsorted' ? -1 : a.localeCompare(b)))
  if (arr.groupBy === 'status') keys.sort((a, b) => ['Reading', 'To read', 'Read'].indexOf(a) - ['Reading', 'To read', 'Read'].indexOf(b))
  return keys.map((k) => [k, [...groups.get(k)!].sort(cmp)])
}

/** Groups books, packs them onto shelves by real spine width, and marks the next empty shelves. */
export function planShelves(books: Book[], arr: Arrangement = DEFAULT_ARRANGEMENT): ShelfPlan[] {
  const slots = slotsInFillOrder()
  const plans: ShelfPlan[] = []
  let s = 0
  const usable = SHELF_WIDTH - 1.5
  // Author A–Z runs as one continuous row across shelves, each labelled with its letter range, like a real library.
  const groups: [string, Book[]][] = arr.groupBy === 'author'
    ? [['', arrangeBooks(books, arr).flatMap(([, list]) => list)]]
    : arrangeBooks(books, arr)
  for (const [genre, list] of groups) {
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
      let label: string | null = arr.groupBy === 'none' ? null : genre
      if (arr.groupBy === 'author') {
        const [a, z] = [placed[0], placed[placed.length - 1]].map((p) => groupKey(p.book, 'author'))
        label = a === z ? a : `${a} – ${z}`
      }
      plans.push({ slot: slots[s++], genre: label, books: placed, next: false })
    }
  }
  for (let k = 0; s < slots.length; k++) plans.push({ slot: slots[s++], genre: null, books: [], next: k < 3 })
  return plans
}
