/** Physical book formats. Sizes are in inches. */
export type Format = 'hardcover' | 'cloth' | 'paperback' | 'mass-market'

export type ReadStatus = 'unread' | 'reading' | 'read'

export interface Book {
  id: string
  title: string
  author: string
  pages: number
  format: Format
  genre: string
  spineColor: string
  textColor?: string
  font?: 'sans' | 'serif' | 'condensed'
  isbn?: string
  year?: number
  coverUrl?: string
  status?: ReadStatus
  notes?: string
  /** Manual position from Arrange mode (lower comes first). */
  order?: number
  createdAt?: number
}

export const FORMAT_LABEL: Record<Format, string> = {
  hardcover: 'Hardcover', cloth: 'Clothbound', paperback: 'Paperback', 'mass-market': 'Pocket paperback',
}

export const GENRES = [
  'Fiction', 'Sci-fi', 'Fantasy', 'Mystery', 'Classics', 'Poetry', 'History', 'Biography', 'Science',
  'Philosophy', 'Business', 'Self-help', 'Children', 'Comics', 'Religion', 'Art', 'Travel', 'Cooking', 'Unsorted',
]

const HEIGHTS: Record<Format, number[]> = {
  'mass-market': [6.9],
  paperback: [8.0, 8.25, 8.5],
  cloth: [8.6],
  hardcover: [9.2, 9.4, 9.6],
}
const DEPTHS: Record<Format, number> = { 'mass-market': 4.25, paperback: 5.5, cloth: 5.8, hardcover: 6.25 }

/** Height, spine thickness and depth of a book in inches. About 444 pages per inch, plus the cover. */
export function bookSize(book: Book) {
  const hs = HEIGHTS[book.format]
  const hash = [...book.id].reduce((a, c) => a + c.charCodeAt(0), 0)
  const height = hs[hash % hs.length]
  const board = book.format === 'hardcover' || book.format === 'cloth' ? 0.28 : 0.06
  const thickness = Math.max(book.pages / 444 + board, 0.32)
  return { height, thickness, depth: DEPTHS[book.format] }
}

type Row = [string, string, number, Format, string, string?, Book['font']?]
const D = '#16110D'
const CATALOG: Record<string, Row[]> = {
  'Sci-fi': [
    ['Dune', 'Frank Herbert', 617, 'paperback', '#C7782F', D, 'condensed'],
    ['Foundation', 'Isaac Asimov', 255, 'mass-market', '#1F3B5C'],
    ['Hyperion', 'Dan Simmons', 482, 'mass-market', '#2B2B3A'],
    ['Solaris', 'Stanisław Lem', 204, 'paperback', '#E4DCC8', D, 'serif'],
    ['Neuromancer', 'William Gibson', 271, 'paperback', '#0F1A14', '#7CE3A1', 'condensed'],
    ['The Martian', 'Andy Weir', 369, 'hardcover', '#B5402A'],
    ['Project Hail Mary', 'Andy Weir', 476, 'hardcover', '#E9D9A6', D],
  ],
  Fantasy: [
    ['The Hobbit', 'J.R.R. Tolkien', 310, 'cloth', '#2E4A33'],
    ['A Wizard of Earthsea', 'Ursula K. Le Guin', 183, 'paperback', '#C8A15A', D, 'serif'],
    ['Circe', 'Madeline Miller', 393, 'hardcover', '#D9A33C', D, 'serif'],
    ['Piranesi', 'Susanna Clarke', 245, 'hardcover', '#2F5E6E'],
    ['The Name of the Wind', 'Patrick Rothfuss', 662, 'paperback', '#6E2B1F'],
    ['The Way of Kings', 'Brandon Sanderson', 1007, 'hardcover', '#2D3E5A'],
  ],
  Classics: [
    ['Pride and Prejudice', 'Jane Austen', 432, 'cloth', '#7A2E2E'],
    ['Dracula', 'Bram Stoker', 418, 'paperback', '#141414', '#C9302C', 'serif'],
    ['Middlemarch', 'George Eliot', 880, 'paperback', '#E8E2D4', D, 'serif'],
    ['Jane Eyre', 'Charlotte Brontë', 532, 'cloth', '#2F3E2E'],
    ['Moby-Dick', 'Herman Melville', 654, 'cloth', '#1E2D44'],
    ['The Great Gatsby', 'F. Scott Fitzgerald', 180, 'mass-market', '#18233F', '#E9C46A'],
  ],
  History: [
    ['Sapiens', 'Yuval Noah Harari', 464, 'hardcover', '#F3EFE6', D],
    ['SPQR', 'Mary Beard', 608, 'hardcover', '#8E1C1C', '#F3E9DA', 'serif'],
    ['The Silk Roads', 'Peter Frankopan', 645, 'paperback', '#C49A3A', D],
    ['India After Gandhi', 'Ramachandra Guha', 900, 'paperback', '#D7C7A5', D, 'serif'],
    ['The Guns of August', 'Barbara W. Tuchman', 511, 'paperback', '#2B2B2B'],
  ],
}

/** Sample books for the empty state and development. Real books come from the user's account. */
export const SAMPLE_BOOKS: Book[] = Object.entries(CATALOG).flatMap(([genre, rows]) =>
  rows.map(([title, author, pages, format, spineColor, textColor, font], i) => ({
    id: `${genre}-${i}`, title, author, pages, format, genre, spineColor, textColor, font,
  })),
)
