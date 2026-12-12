import { onAuthStateChanged, type User } from 'firebase/auth'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import ArrangePanel from './components/ArrangePanel'
import BookCard from './components/BookCard'
import Icon from './components/Icon'
import ShelfSearch, { matchBooks } from './components/ShelfSearch'
import { type Book, SAMPLE_BOOKS } from './lib/books'
import { auth, firebaseReady, googleProvider } from './lib/firebase'
import { removeBook, saveOrder, updateBook, watchBooks } from './lib/library'
import { isNative, onBackButton, signInWithGoogle, signOutEverywhere } from './lib/native'
import type { CameraApi } from './scene/LibraryScene'
import { type Arrangement, arrangeBooks, DEFAULT_ARRANGEMENT } from './scene/layout'

const LibraryScene = lazy(() => import('./scene/LibraryScene'))
const AddBookSheet = lazy(() => import('./components/AddBookSheet'))

const ARRANGE_KEY = 'libra.arrangement'
const loadArrangement = (): Arrangement => {
  try { return { ...DEFAULT_ARRANGEMENT, ...JSON.parse(localStorage.getItem(ARRANGE_KEY) ?? '{}') } } catch { return DEFAULT_ARRANGEMENT }
}

type Panel = 'add' | 'arrange' | 'account' | 'signin' | null

export default function App() {
  const [user, setUser] = useState<User | null>(null)
  const [authReady, setAuthReady] = useState(!auth)
  const [myBooks, setMyBooks] = useState<Book[] | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [focus, setFocus] = useState<{ id: string; key: number; zoom?: boolean } | null>(null)
  const [panel, setPanel] = useState<Panel>(null)
  const [arrangement, setArrangement] = useState<Arrangement>(loadArrangement)
  const [toast, setToast] = useState('')
  const [query, setQuery] = useState('')
  const cameraApi = useRef<CameraApi | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const lastAdded = useRef<string | null>(null)

  useEffect(() => (auth ? onAuthStateChanged(auth, (u) => { setUser(u); setAuthReady(true) }) : undefined), [])
  useEffect(() => {
    if (!user) { setMyBooks(null); return }
    return watchBooks(user.uid, setMyBooks, (e) => setToast('Sync problem: ' + e.message))
  }, [user])
  useEffect(() => { localStorage.setItem(ARRANGE_KEY, JSON.stringify(arrangement)) }, [arrangement])
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), 3200)
    return () => clearTimeout(t)
  }, [toast])

  // Signed out: sample shelves to look around. Signed in: only your own books, even when there are none yet.
  const showingSamples = !user
  const books = showingSamples ? SAMPLE_BOOKS : (myBooks ?? [])
  const loading = !!user && myBooks === null
  const selected = books.find((b) => b.id === selectedId) ?? null

  // Search as you type: every match glows, and the view turns and zooms to the best one.
  const hits = useMemo(() => matchBooks(books, query), [books, query])
  const matches = useMemo(() => new Set(query.trim() ? hits.map((b) => b.id) : []), [hits, query])
  useEffect(() => {
    if (!hits[0]) return
    const t = setTimeout(() => setFocus({ id: hits[0].id, key: Date.now(), zoom: true }), 280)
    return () => clearTimeout(t)
  }, [hits])

  const signIn = async () => {
    if (!auth) return
    try {
      await signInWithGoogle(auth, googleProvider)
      setPanel((p) => (p === 'signin' ? 'add' : p))
    } catch (e) {
      const code = (e as { code?: string }).code
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request' && !/cancel/i.test((e as Error).message)) setToast('Sign-in failed: ' + (e as Error).message)
    }
  }

  const select = useCallback((b: Book) => { setSelectedId(b.id); setPanel(null); setFocus({ id: b.id, key: Date.now() }) }, [])
  const findOnShelf = useCallback((b: Book) => { setSelectedId(b.id); setPanel(null); setFocus({ id: b.id, key: Date.now(), zoom: true }) }, [])
  const closePanel = useCallback(() => {
    setPanel(null)
    const id = lastAdded.current
    lastAdded.current = null
    if (id) { setSelectedId(id); setFocus({ id, key: Date.now(), zoom: true }) }
  }, [])

  // Keyboard on computers: arrows turn, + and − zoom, 0 recentres, / searches.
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

  // Android back button: close what's open first.
  const openRef = useRef({ panel, selectedId, query })
  openRef.current = { panel, selectedId, query }
  useEffect(() => {
    let off = () => {}
    onBackButton(() => {
      const o = openRef.current
      if (o.panel) { closePanel(); return true }
      if (o.selectedId) { setSelectedId(null); return true }
      if (o.query) { setQuery(''); return true }
      return false
    }).then((f) => { off = f })
    return () => off()
  }, [closePanel])

  const onAdded = useCallback((id: string, title: string, saved: Promise<void>) => {
    lastAdded.current = id
    saved.catch((e) => setToast(`Couldn’t save “${title}”: ${e.message}`))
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

  const count = books.length
  const subtitle = showingSamples ? 'Sample shelves'
    : loading ? 'Opening your library…'
    : `${count} book${count === 1 ? '' : 's'} · ${new Set(books.map((b) => b.genre)).size} shelves`

  return (
    <div className={isNative ? 'app native' : 'app'}>
      <Suspense fallback={<div className="loading"><span className="spinner" /></div>}>
        <LibraryScene apiRef={cameraApi} books={books} arrangement={arrangement} selectedId={selectedId ?? undefined} focusId={focus}
          matches={matches} onSelect={select} onMiss={() => setSelectedId(null)} />
      </Suspense>

      <header className="topbar">
        <div className="brand">
          <span className="logo" aria-hidden="true"><i /><i /><i /></span>
          <div>
            <h1>Libra</h1>
            <p>{subtitle}</p>
          </div>
        </div>
        {firebaseReady && auth && authReady && (
          user ? (
            <button type="button" className="avatar" aria-label="Account" onClick={() => setPanel(panel === 'account' ? null : 'account')}>
              {user.photoURL ? <img src={user.photoURL} alt="" referrerPolicy="no-referrer" /> : <Icon name="user" />}
            </button>
          ) : (
            <button type="button" className="signin-btn" onClick={signIn}><Icon name="google" size={18} />Sign in</button>
          )
        )}
      </header>

      {panel === 'account' && user && (
        <div className="popover" role="dialog" aria-label="Account">
          <p className="pop-name">{user.displayName ?? 'Signed in'}</p>
          <p className="muted small">{count} books, synced across your devices</p>
          <button type="button" className="pop-item" onClick={() => { setPanel(null); signOutEverywhere(auth!) }}><Icon name="logout" size={18} />Sign out</button>
        </div>
      )}

      {count > 0 && <ShelfSearch query={query} onQuery={setQuery} hits={hits} onPick={findOnShelf} inputRef={searchRef} />}

      {!showingSamples && !loading && count === 0 && !panel && (
        <div className="empty">
          <div className="empty-card">
            <span className="empty-icon"><Icon name="open" size={30} /></span>
            <h2>Your shelves are waiting</h2>
            <p>Scan the barcode on any book and it floats onto its shelf, sized like the real thing.</p>
            <button type="button" className="cta" onClick={() => setPanel('add')}><Icon name="scan" size={20} />Add your first book</button>
          </div>
        </div>
      )}

      {!selected && (
        <nav className="dock" aria-label="Library">
          <button type="button" className={panel === 'arrange' ? 'dock-btn on' : 'dock-btn'} onClick={() => setPanel(panel === 'arrange' ? null : 'arrange')}>
            <Icon name="layers" /><span>Arrange</span>
          </button>
          <button type="button" className="fab" aria-label="Add a book" onClick={() => setPanel(user ? 'add' : 'signin')}>
            <Icon name="plus" size={28} />
          </button>
          <button type="button" className="dock-btn" onClick={() => { cameraApi.current?.recenter(); setQuery('') }}>
            <Icon name="target" /><span>Centre</span>
          </button>
        </nav>
      )}

      {selected && (
        <BookCard book={selected} editable={!!user} onClose={() => setSelectedId(null)}
          onChange={change} onMove={move} onRemove={remove} />
      )}
      {panel === 'arrange' && <ArrangePanel value={arrangement} onChange={setArrangement} onClose={() => setPanel(null)} />}
      {panel === 'add' && user && (
        <Suspense fallback={null}>
          <AddBookSheet uid={user.uid} books={myBooks ?? []} onClose={closePanel} onAdded={onAdded} />
        </Suspense>
      )}
      {panel === 'signin' && (
        <div className="scrim" onClick={() => setPanel(null)}>
          <section className="sheet" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className="grip" />
            <div className="sheet-body center">
              <span className="empty-icon"><Icon name="open" size={30} /></span>
              <h2 className="serif">Start your library</h2>
              <p className="muted">Sign in so your books are saved and stay in sync on your phone and computer.</p>
              <button type="button" className="cta google" disabled={!auth} onClick={signIn}><Icon name="google" size={20} />Continue with Google</button>
            </div>
          </section>
        </div>
      )}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  )
}
