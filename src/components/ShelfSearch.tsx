import { type RefObject, useState } from 'react'
import type { Book } from '../lib/books'
import Icon from './Icon'

/** Lower-case, and also a version without accents or vowel signs, so "Bronte" finds "Brontë" in any script. */
const fold = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLocaleLowerCase()
const plain = (s: string) => s.normalize('NFC').toLocaleLowerCase()

export function matchBooks(books: Book[], q: string): Book[] {
  const query = q.trim()
  if (!query) return []
  const [p, f] = [plain(query), fold(query)]
  const digits = query.replace(/[^0-9Xx]/g, '')
  const scored = books.map((b) => {
    const title = plain(b.title), author = plain(b.author)
    let score = 0
    if (title.startsWith(p)) score = 4
    else if (title.includes(p)) score = 3
    else if (author.includes(p)) score = 2
    else if (fold(b.title).includes(f) || fold(b.author).includes(f)) score = 1
    else if (digits.length >= 10 && b.isbn?.includes(digits)) score = 4
    return { b, score }
  })
  return scored.filter((x) => x.score > 0).sort((a, b) => b.score - a.score || a.b.title.localeCompare(b.b.title)).map((x) => x.b)
}

export default function ShelfSearch({ query, onQuery, hits, onPick, inputRef }: {
  query: string; onQuery: (q: string) => void; hits: Book[]; onPick: (b: Book) => void
  inputRef?: RefObject<HTMLInputElement | null>
}) {
  const [open, setOpen] = useState(false)
  const pick = (b: Book) => { onPick(b); setOpen(false); inputRef?.current?.blur() }
  return (
    <div className="shelf-search">
      <div className="search-pill">
        <Icon name="search" size={18} />
        <input ref={inputRef} type="search" enterKeyHint="search" placeholder="Find a book on your shelves" value={query} aria-label="Find a book on your shelves"
          onChange={(e) => { onQuery(e.target.value); setOpen(true) }} onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => { if (e.key === 'Enter' && hits[0]) pick(hits[0]); if (e.key === 'Escape') { onQuery(''); inputRef?.current?.blur() } }} />
        {query && <button type="button" className="clear" aria-label="Clear search" onMouseDown={(e) => e.preventDefault()} onClick={() => onQuery('')}><Icon name="close" size={16} /></button>}
      </div>
      {open && query.trim() && (
        <ul className="hits" role="listbox">
          {hits.length ? hits.slice(0, 8).map((b) => (
            <li key={b.id}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(b)}>
                <span className="spine-dot" style={{ background: b.spineColor }} />
                <span><strong>{b.title}</strong><small>{b.author} · {b.genre}</small></span>
              </button>
            </li>
          )) : <li className="none">Not on your shelves yet</li>}
        </ul>
      )}
    </div>
  )
}
