import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth'
import { useEffect, useState } from 'react'
import { type Book, bookSize, SAMPLE_BOOKS } from './lib/books'
import { auth, firebaseReady, googleProvider } from './lib/firebase'
import { watchBooks } from './lib/library'
import { LibraryScene } from './scene/LibraryScene'

const FORMAT_LABEL: Record<Book['format'], string> = {
  hardcover: 'Hardcover', cloth: 'Clothbound hardcover', paperback: 'Paperback', 'mass-market': 'Pocket paperback',
}

export default function App() {
  const [user, setUser] = useState<User | null>(null)
  const [myBooks, setMyBooks] = useState<Book[] | null>(null)
  useEffect(() => (auth ? onAuthStateChanged(auth, setUser) : undefined), [])
  useEffect(() => {
    if (!user) { setMyBooks(null); return }
    return watchBooks(user.uid, setMyBooks)
  }, [user])
  // Until you sign in (or while your library is empty) the shelves show sample books.
  const showingSamples = !myBooks || myBooks.length === 0
  const books = showingSamples ? SAMPLE_BOOKS : myBooks
  const [selected, setSelected] = useState<Book | null>(null)
  const genres = new Set(books.map((b) => b.genre)).size
  return (
    <div className="app">
      <LibraryScene books={books} onSelect={setSelected} />
      <header className="hud-top">
        <h1>My Library</h1>
        <p>{books.length} books · {genres} genres{showingSamples ? ' · sample books' : ''}</p>
      </header>
      {firebaseReady && auth && (
        <button className="account" type="button" onClick={() => { if (!auth) return; if (user) signOut(auth); else signInWithPopup(auth, googleProvider) }}>
          {user ? 'Sign out' : 'Sign in'}
        </button>
      )}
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
