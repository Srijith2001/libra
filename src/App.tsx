import { onAuthStateChanged, type User } from 'firebase/auth'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import ArrangePanel from './components/ArrangePanel'
import BookCard from './components/BookCard'
import ShelfSearch from './components/ShelfSearch'
import ViewControls from './components/ViewControls'
import type { CameraApi } from './scene/LibraryScene'
import { type Book, SAMPLE_BOOKS } from './lib/books'
import { auth, firebaseReady, googleProvider } from './lib/firebase'
import { onBackButton, signInWithGoogle, signOutEverywhere } from './lib/native'
import { removeBook, saveOrder, updateBook, watchBooks } from './lib/library'
import { type Arrangement, arrangeBooks, DEFAULT_ARRANGEMENT } from './scene/layout'

const LibraryScene = lazy(() => import('./scene/LibraryScene'))
const AddBookSheet = lazy(() => import('./components/AddBookSheet'))

const ARRANGE_KEY = 'libra.arrangement'
const loadArrangement = (): Arrangement => {
  try { return { ...DEFAULT_ARRANGEMENT, ...JSON.parse(localStorage.getItem(ARRANGE_KEY) ?? '{}') } } catch { return DEFAULT_ARRANGEMENT }
}

export default function App() {
  const [user, setUser] = useState<User | null>(null)
  const [authReady, setAuthReady] = useState(!auth)
  const [myBooks, setMyBooks] = useState<Book[] | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [focus, setFocus] = useState<{ id: string; key: number; zoom?: boolean } | null>(null)
  const cameraApi = useRef<CameraApi | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const [panel, setPanel] = useState<'add' | 'arrange' | null>(null)
  const [arrangement, setArrangement] = useState<Arrangement>(loadArrangement)
  const [toast, setToast] = useState('')

  useEffect(() => (auth ? onAuthStateChanged(auth, (u) => { setUser(u); setAuthReady(true) }) : undefined), [])
  useEffect(() => {
    if (!user) { setMyBooks(null); return }
    return watchBooks(user.uid, setMyBooks, (e) => setToast('Sync problem: ' + e.message))
  }, [user])
  useEffect(() => { localStorage.setItem(ARRANGE_KEY, JSON.stringify(arrangement)) }, [arrangement])
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), 3500)
    return () => clearTimeout(t)
  }, [toast])

  // Until you sign in (or while your library is empty) the shelves show sample books.
  const showingSamples = !myBooks || myBooks.length === 0
  const books = showingSamples ? SAMPLE_BOOKS : myBooks
  const selected = books.find((b) => b.id === selectedId) ?? null
  const genres = useMemo(() => new Set(books.map((b) => b.genre)).size, [books])

  const signIn = async () => {
    if (!auth) return
    try { await signInWithGoogle(auth, googleProvider) } catch (e) {
      const code = (e as { code?: string }).code
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request' && !/cancel/i.test((e as Error).message)) setToast('Sign-in failed: ' + (e as Error).message)
    }
  }

  const select = useCallback((b: Book) => { setSelectedId(b.id); setPanel(null); setFocus({ id: b.id, key: Date.now() }) }, [])
  const findOnShelf = useCallback((b: Book) => { setSelectedId(b.id); setPanel(null); setFocus({ id: b.id, key: Date.now(), zoom: true }) }, [])

  // Keyboard: arrows turn, + and − zoom, 0 recentres, / searches.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (panel === 'add' || t.closest('input, textarea, select')) return
      const api = cameraApi.current
      const k: Record<string, () => void> = {
        ArrowLeft: () => api?.turn(Math.PI / 7.5, 0), ArrowRight: () => api?.turn(-Math.PI / 7.5, 0),
        ArrowUp: () => api?.turn(0, 0.22), ArrowDown: () => api?.turn(0, -0.22),
        '+': () => api?.zoom(0.8), '=': () => api?.zoom(0.8), '-': () => api?.zoom(1.25), '0': () => api?.recenter(),
        '/': () => searchRef.current?.focus(), Escape: () => { setSelectedId(null); setPanel(null) },
      }
      if (k[e.key]) { e.preventDefault(); k[e.key]() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [panel])

  // Android back button: close the open card or sheet first.
  const openRef = useRef({ panel, selectedId })
  openRef.current = { panel, selectedId }
  useEffect(() => {
    let off = () => {}
    onBackButton(() => {
      const o = openRef.current
      if (o.panel) { setPanel(null); return true }
      if (o.selectedId) { setSelectedId(null); return true }
      return false
    }).then((f) => { off = f })
    return () => off()
  }, [])

  const onAdded = useCallback((id: string, title: string, saved: Promise<void>) => {
    saved.catch((e) => setToast(`Couldn’t save “${title}”: ${e.message}`))
    setPanel(null)
    setSelectedId(id)
    setFocus({ id, key: Date.now(), zoom: true })
    setToast(`“${title}” is on your shelf`)
  }, [])

  const change = (patch: Partial<Book>) => {
    if (!user || !selected) return
    updateBook(user.uid, selected.id, patch).catch((e) => setToast('Couldn’t save: ' + e.message))
    if (patch.genre && arrangement.groupBy === 'genre') setFocus({ id: selected.id, key: Date.now() })
  }

  const move = (dir: -1 | 1) => {
    if (!user || !selected) return
    const group = arrangeBooks(books, arrangement).find(([, list]) => list.some((b) => b.id === selected.id))
    if (!group) return
    const ids = group[1].map((b) => b.id)
    const i = ids.indexOf(selected.id)
    const j = i + dir
    if (j < 0 || j >= ids.length) { setToast(dir < 0 ? 'Already first on this shelf' : 'Already last on this shelf'); return }
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    if (arrangement.sortBy !== 'custom') setArrangement({ ...arrangement, sortBy: 'custom' })
    saveOrder(user.uid, ids).catch((e) => setToast('Couldn’t save: ' + e.message))
  }

  const remove = () => {
    if (!user || !selected) return
    const title = selected.title
    setSelectedId(null)
    removeBook(user.uid, selected.id).then(() => setToast(`Removed “${title}”`)).catch((e) => setToast('Couldn’t remove: ' + e.message))
  }

  return (
    <div className="app">
      <Suspense fallback={<div className="loading">Opening the library…</div>}>
        <LibraryScene apiRef={cameraApi} books={books} arrangement={arrangement} selectedId={selectedId ?? undefined} focusId={focus}
          onSelect={select} onMiss={() => setSelectedId(null)} />
      </Suspense>
      <header className="hud-top">
        <h1>{user ? 'My Library' : 'Libra'}</h1>
        <p>{showingSamples ? 'Sample shelves · ' : ''}{books.length} book{books.length === 1 ? '' : 's'} · {genres} genre{genres === 1 ? '' : 's'}</p>
      </header>
      <ShelfSearch books={books} onPick={findOnShelf} inputRef={searchRef} />
      {!selected && !panel && <ViewControls api={cameraApi} />}
      {firebaseReady && auth && authReady && (
        <button className="account" type="button" onClick={() => (user ? signOutEverywhere(auth!) : signIn())}>
          {user ? 'Sign out' : 'Sign in'}
        </button>
      )}
      {!selected && !panel && <p className="hint">Drag or use the arrows to look around · Pinch to zoom · Tap a book</p>}
      <footer className="hud-bottom">
        <button className="ghost" type="button" onClick={() => { setPanel(panel === 'arrange' ? null : 'arrange'); setSelectedId(null) }}>Arrange</button>
        <button className="primary" type="button" onClick={() => { setSelectedId(null); setPanel('add') }}>+ Add book</button>
      </footer>
      {selected && (
        <BookCard book={selected} editable={!!user && !showingSamples} onClose={() => setSelectedId(null)}
          onChange={change} onMove={move} onRemove={remove} />
      )}
      {panel === 'arrange' && <ArrangePanel value={arrangement} onChange={setArrangement} onClose={() => setPanel(null)} />}
      {panel === 'add' && (user ? (
        <Suspense fallback={null}>
          <AddBookSheet uid={user.uid} books={myBooks ?? []} onClose={() => setPanel(null)} onAdded={onAdded} />
        </Suspense>
      ) : (
        <div className="sheet-backdrop" onClick={() => setPanel(null)}>
          <section className="sheet signin" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <button className="close" type="button" aria-label="Close" onClick={() => setPanel(null)}>×</button>
            <h2>Start your library</h2>
            <p>Sign in so your books are saved and stay in sync on your phone and computer.</p>
            <button className="primary wide" type="button" disabled={!auth} onClick={async () => { await signIn(); }}>Continue with Google</button>
          </section>
        </div>
      ))}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  )
}
