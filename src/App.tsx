import { useState } from 'react'
import { type Book, bookSize, SAMPLE_BOOKS } from './lib/books'
import { LibraryScene } from './scene/LibraryScene'

const FORMAT_LABEL: Record<Book['format'], string> = {
  hardcover: 'Hardcover', cloth: 'Clothbound hardcover', paperback: 'Paperback', 'mass-market': 'Pocket paperback',
}

export default function App() {
  const [books] = useState<Book[]>(SAMPLE_BOOKS)
  const [selected, setSelected] = useState<Book | null>(null)
  const genres = new Set(books.map((b) => b.genre)).size
  return (
    <div className="app">
      <LibraryScene books={books} onSelect={setSelected} />
      <header className="hud-top">
        <h1>My Library</h1>
        <p>{books.length} books · {genres} genres · sample books</p>
      </header>
      <p className="hint">Drag to look around · Tap a book</p>
      <footer className="hud-bottom">
        <button className="primary" type="button" disabled title="Coming in the next step">+ Add book</button>
      </footer>
      {selected && (
        <aside className="card" aria-live="polite">
          <button className="close" type="button" aria-label="Close" onClick={() => setSelected(null)}>×</button>
          <h2>{selected.title}</h2>
          <p>{selected.author} · {selected.genre}</p>
          <p className="meta">
            {FORMAT_LABEL[selected.format]} · {selected.pages} pages · {bookSize(selected).height} in tall
          </p>
        </aside>
      )}
    </div>
  )
}
