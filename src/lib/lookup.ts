import type { Format } from './books'
import { normalizeIsbn } from './isbn'

/** A book found online, before the user confirms it. */
export interface Found {
  key: string
  title: string
  author: string
  pages?: number
  year?: number
  isbn?: string
  coverUrl?: string
  genre: string
  format?: Format
  source: 'Open Library' | 'Google Books'
}

const TIMEOUT = 8000
async function getJson<T>(url: string): Promise<T | null> {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), TIMEOUT)
  try {
    const r = await fetch(url, { signal: ctrl.signal })
    return r.ok ? ((await r.json()) as T) : null
  } catch {
    return null
  } finally {
    clearTimeout(t)
  }
}

const GENRE_WORDS: [string, string[]][] = [
  ['Sci-fi', ['science fiction', 'sci-fi', 'space opera', 'cyberpunk', 'dystopi']],
  ['Fantasy', ['fantasy', 'magic', 'dragons', 'wizards']],
  ['Mystery', ['mystery', 'detective', 'crime', 'thriller', 'suspense', 'murder']],
  ['Poetry', ['poetry', 'poems', 'verse']],
  ['Biography', ['biography', 'autobiography', 'memoir']],
  ['History', ['history', 'historical', 'war', 'civilization']],
  ['Science', ['science', 'physics', 'biology', 'chemistry', 'mathematics', 'astronomy', 'evolution', 'genetics']],
  ['Philosophy', ['philosophy', 'ethics', 'stoic']],
  ['Business', ['business', 'economics', 'management', 'finance', 'entrepreneur', 'investing']],
  ['Self-help', ['self-help', 'self help', 'personal development', 'psychology', 'habits', 'motivation']],
  ['Children', ['juvenile', "children's", 'picture book']],
  ['Comics', ['comic', 'graphic novel', 'manga']],
  ['Religion', ['religion', 'spiritual', 'theology', 'bible', 'hindu', 'buddhis']],
  ['Art', ['art', 'design', 'photography', 'architecture']],
  ['Travel', ['travel', 'guidebook']],
  ['Cooking', ['cooking', 'cookbook', 'recipes', 'food']],
  ['Classics', ['classic', 'english literature', 'victorian']],
  ['Fiction', ['fiction', 'novel', 'literature']],
]

export function guessGenre(subjects: string[]): string {
  const text = subjects.join(' | ').toLowerCase()
  for (const [genre, words] of GENRE_WORDS) if (words.some((w) => text.includes(w))) return genre
  return 'Unsorted'
}

function guessFormat(physical?: string): Format | undefined {
  const p = (physical ?? '').toLowerCase()
  if (p.includes('mass market')) return 'mass-market'
  if (p.includes('hard')) return 'hardcover'
  if (p.includes('paper') || p.includes('soft')) return 'paperback'
  return undefined
}

const yearOf = (s?: string) => {
  const m = s?.match(/\d{4}/)
  return m ? Number(m[0]) : undefined
}
const https = (u?: string) => u?.replace(/^http:/, 'https:')

interface OLEdition {
  title?: string; number_of_pages?: number; physical_format?: string; publish_date?: string
  authors?: { key: string }[]; works?: { key: string }[]; covers?: number[]; subjects?: string[]
}
interface GBItem {
  id: string
  volumeInfo: {
    title?: string; subtitle?: string; authors?: string[]; pageCount?: number; publishedDate?: string
    categories?: string[]; imageLinks?: { thumbnail?: string }; industryIdentifiers?: { type: string; identifier: string }[]
  }
}

function fromGoogle(item: GBItem): Found | null {
  const v = item.volumeInfo
  if (!v.title) return null
  const isbn = v.industryIdentifiers?.find((i) => i.type === 'ISBN_13')?.identifier
    ?? normalizeIsbn(v.industryIdentifiers?.find((i) => i.type === 'ISBN_10')?.identifier ?? '') ?? undefined
  return {
    key: 'gb-' + item.id, title: v.title, author: v.authors?.join(', ') ?? '', pages: v.pageCount || undefined,
    year: yearOf(v.publishedDate), isbn, coverUrl: https(v.imageLinks?.thumbnail?.replace('&edge=curl', '')),
    genre: guessGenre(v.categories ?? []), source: 'Google Books',
  }
}

/** Open Library's cover for an ISBN, if it has one (`default=false` makes a missing cover a 404). */
function coverByIsbn(isbn: string): Promise<string | undefined> {
  const url = `https://covers.openlibrary.org/b/isbn/${isbn}-M.jpg?default=false`
  return new Promise((resolve) => {
    const img = new Image()
    const t = setTimeout(() => resolve(undefined), 5000)
    img.onload = () => { clearTimeout(t); resolve(img.naturalWidth > 1 ? url : undefined) }
    img.onerror = () => { clearTimeout(t); resolve(undefined) }
    img.src = url
  })
}

/** Looks a book up by ISBN: Open Library first (it has formats), then Google Books. */
export async function lookupIsbn(raw: string): Promise<Found | null> {
  const isbn = normalizeIsbn(raw)
  if (!isbn) return null
  const ed = await getJson<OLEdition>(`https://openlibrary.org/isbn/${isbn}.json`)
  if (ed?.title) {
    const [author, work] = await Promise.all([
      ed.authors?.[0] ? getJson<{ name?: string }>(`https://openlibrary.org${ed.authors[0].key}.json`) : null,
      ed.works?.[0] ? getJson<{ subjects?: string[]; covers?: number[] }>(`https://openlibrary.org${ed.works[0].key}.json`) : null,
    ])
    const cover = ed.covers?.find((c) => c > 0) ?? work?.covers?.find((c) => c > 0)
    return {
      key: 'ol-' + isbn, title: ed.title, author: author?.name ?? '', pages: ed.number_of_pages, year: yearOf(ed.publish_date),
      isbn, coverUrl: cover ? `https://covers.openlibrary.org/b/id/${cover}-M.jpg` : await coverByIsbn(isbn),
      genre: guessGenre([...(ed.subjects ?? []), ...(work?.subjects ?? [])]), format: guessFormat(ed.physical_format),
      source: 'Open Library',
    }
  }
  const gb = await getJson<{ items?: GBItem[] }>(`https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn}`)
  const hit = gb?.items?.[0] ? fromGoogle(gb.items[0]) : null
  return hit ? { ...hit, isbn } : null
}

interface OLDoc {
  key: string; title?: string; author_name?: string[]; first_publish_year?: number; isbn?: string[]
  cover_i?: number; number_of_pages_median?: number; subject?: string[]
}

/** Searches by title and/or author. */
export async function searchBooks(q: string): Promise<Found[]> {
  const query = q.trim()
  if (!query) return []
  const fields = 'key,title,author_name,first_publish_year,isbn,cover_i,number_of_pages_median,subject'
  const ol = await getJson<{ docs?: OLDoc[] }>(
    `https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=12&fields=${fields}`,
  )
  const found: Found[] = (ol?.docs ?? []).filter((d) => d.title).map((d) => ({
    key: 'ol' + d.key, title: d.title!, author: d.author_name?.join(', ') ?? '', pages: d.number_of_pages_median,
    year: d.first_publish_year, isbn: d.isbn?.map((i) => normalizeIsbn(i)).find(Boolean) ?? undefined,
    coverUrl: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : undefined,
    genre: guessGenre(d.subject ?? []), source: 'Open Library' as const,
  }))
  if (found.length >= 3) return found
  const gb = await getJson<{ items?: GBItem[] }>(
    `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(query)}&maxResults=12`,
  )
  return [...found, ...(gb?.items ?? []).map(fromGoogle).filter((x): x is Found => !!x)]
}
