import * as THREE from 'three'
import { type Book, bookSize } from './books'

const FONTS = {
  // Noto fonts cover Indian and other scripts on Android, Windows and Mac.
  sans: '700 {s}px Inter, system-ui, "Noto Sans", "Nirmala UI", sans-serif',
  serif: '400 {s}px "Libre Baskerville", Georgia, "Noto Serif", "Nirmala UI", serif',
  condensed: '600 {s}px Oswald, "Arial Narrow", "Noto Sans", "Nirmala UI", sans-serif',
}
const PX_PER_INCH = 48
const cache = new Map<string, THREE.CanvasTexture>()

/** Draws a book's spine (title, author, shading, gilt bands) onto a canvas texture. */
export function spineTexture(book: Book): THREE.CanvasTexture {
  const key = [book.id, book.format, book.spineColor, book.textColor, book.title, book.author, book.pages].join('|')
  const hit = cache.get(key)
  if (hit) return hit
  const { height, thickness } = bookSize(book)
  const w = Math.max(16, Math.round(thickness * PX_PER_INCH))
  const h = Math.round(height * PX_PER_INCH)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')!
  const cloth = book.format === 'cloth'
  const rounded = cloth || book.format === 'hardcover'
  g.fillStyle = book.spineColor
  g.fillRect(0, 0, w, h)
  const shade = g.createLinearGradient(0, 0, w, 0)
  shade.addColorStop(0, 'rgba(0,0,0,0.38)')
  shade.addColorStop(rounded ? 0.16 : 0.08, 'rgba(255,255,255,0.12)')
  shade.addColorStop(rounded ? 0.45 : 0.9, 'rgba(255,255,255,0)')
  shade.addColorStop(1, 'rgba(0,0,0,0.32)')
  g.fillStyle = shade
  g.fillRect(0, 0, w, h)

  const ink = cloth ? '#D8B96A' : (book.textColor ?? '#F3E9DA')
  g.fillStyle = ink
  g.strokeStyle = ink
  if (cloth) {
    for (const y of [10, 16, h - 16, h - 10]) g.fillRect(3, y, w - 6, 1.5)
  }
  const font = FONTS[book.font ?? (book.format === 'mass-market' ? 'condensed' : cloth ? 'serif' : 'sans')]
  const size = Math.min(w * 0.5, 22)
  // Text reads top to bottom, as on most English-language spines.
  g.save()
  g.translate(w / 2, 0)
  g.rotate(Math.PI / 2)
  g.textBaseline = 'middle'
  g.font = font.replace('{s}', String(size))
  const title = book.format === 'mass-market' ? book.title.toUpperCase() : book.title
  const top = cloth ? 26 : 14
  g.fillText(title, top, 0, h * 0.62)
  g.font = font.replace('{s}', String(size * 0.7))
  g.globalAlpha = 0.85
  const authorWidth = Math.min(g.measureText(book.author).width, h * 0.3)
  g.fillText(book.author, h - authorWidth - (cloth ? 26 : 22), 0, h * 0.3)
  g.restore()

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  cache.set(key, tex)
  return tex
}
