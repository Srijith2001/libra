import { useEffect, useRef, useState } from 'react'
import { type Book, type Format, FORMAT_LABEL, GENRES, type ReadStatus } from '../lib/books'
import { findIsbn } from '../lib/barcode'
import { normalizeIsbn } from '../lib/isbn'
import { isNative, nativeScanIsbn } from '../lib/native'
import { addBook } from '../lib/library'
import { type Found, lookupIsbn, searchBooks } from '../lib/lookup'
import { inkFor, spineColorFromCover } from '../lib/spineColor'

type Tab = 'scan' | 'photo' | 'isbn' | 'search'
const TABS: [Tab, string][] = [['scan', 'Scan'], ['photo', 'Photo'], ['isbn', 'ISBN'], ['search', 'Search']]
const FORMATS: [Format, string, number][] = [
  ['hardcover', 'Hardcover', 9.4], ['cloth', 'Clothbound', 8.6], ['paperback', 'Paperback', 8.25], ['mass-market', 'Pocket', 6.9],
]

interface Draft {
  title: string; author: string; pages: string; year?: number; isbn?: string; coverUrl?: string
  genre: string; format: Format | null; status: ReadStatus
}

const blank = (): Draft => ({ title: '', author: '', pages: '', genre: 'Unsorted', format: null, status: 'unread' })
const toDraft = (f: Found): Draft => ({
  title: f.title, author: f.author, pages: f.pages ? String(f.pages) : '', year: f.year, isbn: f.isbn,
  coverUrl: f.coverUrl, genre: f.genre, format: f.format, status: 'unread',
})

export default function AddBookSheet({ uid, books, onClose, onAdded }: {
  uid: string
  books: Book[]
  onClose: () => void
  onAdded: (id: string, title: string, saved: Promise<void>) => void
}) {
  const [tab, setTab] = useState<Tab>('scan')
  const [draft, setDraft] = useState<Draft | null>(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [results, setResults] = useState<Found[] | null>(null)
  const [query, setQuery] = useState('')
  const [isbn, setIsbn] = useState('')
  const [scanned, setScanned] = useState<{ code: string; title: string; ok: boolean }[]>([])
  const seen = useRef(new Set<string>())

  /** Saves a found book straight to the shelf: everything (shelf, size, colour) is worked out, nothing to fill in. */
  const save = async (d: Draft) => {
    const spineColor = await spineColorFromCover(d.coverUrl, d.title + d.author)
    const fonts: Book['font'][] = ['serif', 'sans', 'condensed']
    return addBook(uid, {
      title: d.title.trim(), author: d.author.trim(), pages: Math.max(24, Math.min(3000, Number(d.pages) || 320)),
      format: d.format ?? 'paperback', genre: d.genre, spineColor, textColor: inkFor(spineColor),
      font: fonts[d.title.length % 3], isbn: d.isbn, year: d.year, coverUrl: d.coverUrl, status: d.status,
    })
  }
  const autoAdd = async (f: Found) => {
    setBusy(`Adding “${f.title}”…`)
    try {
      const { id, saved } = await save(toDraft(f))
      onAdded(id, f.title, saved)
    } catch (e) {
      setBusy(''); setError('Couldn’t save: ' + (e as Error).message)
    }
  }

  /** Scanner keeps running: each new barcode is looked up and shelved, so a whole stack goes in quickly. */
  const onScan = async (code: string) => {
    if (seen.current.has(code)) return
    seen.current.add(code)
    navigator.vibrate?.(60)
    const found = await lookupIsbn(code)
    if (!found) { setScanned((l) => [{ code, title: code + ' (not found)', ok: false }, ...l]); return }
    const { saved } = await save(toDraft(found))
    saved.catch(() => setError(`Couldn’t save “${found.title}”.`))
    setScanned((l) => [{ code, title: found.title, ok: true }, ...l])
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const byIsbn = async (raw: string) => {
    const code = normalizeIsbn(raw)
    if (!code) { setError('That doesn’t look like a valid ISBN. It’s the 10 or 13 digits by the barcode.'); return }
    setError(''); setBusy('Looking up ' + code + '…')
    const found = await lookupIsbn(code)
    setBusy('')
    if (found) autoAdd(found)
    else { setDraft({ ...blank(), isbn: code }); setError('We couldn’t find that ISBN online. Fill in the details and it’ll still go on your shelf.') }
  }

  const runSearch = async (q: string) => {
    if (!q.trim()) return
    setError(''); setBusy('Searching…'); setResults(null)
    const found = await searchBooks(q)
    setBusy('')
    setResults(found)
    if (!found.length) setError('Nothing found. Check the spelling, or add it by hand.')
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <section className="sheet" role="dialog" aria-modal="true" aria-label="Add a book" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-grip" />
        <header className="sheet-head">
          {draft ? (
            <button type="button" className="link" onClick={() => { setDraft(null); setError('') }}>‹ Back</button>
          ) : <span />}
          <h2>{draft ? 'Your copy' : 'Add a book'}</h2>
          <button className="close" type="button" aria-label="Close" onClick={onClose}>×</button>
        </header>

        {draft ? (
          <Confirm draft={draft} setDraft={setDraft} error={error} duplicate={!!draft.isbn && books.some((b) => b.isbn === draft.isbn)}
            onSave={async (d) => {
              setBusy('Putting it on the shelf…')
              try {
                const { id, saved } = await save(d)
                onAdded(id, d.title, saved)
              } catch (e) {
                setBusy('')
                setError('Couldn’t save: ' + (e as Error).message)
              }
            }} busy={busy} />
        ) : (
          <>
            <nav className="tabs" role="tablist">
              {TABS.map(([t, label]) => (
                <button key={t} role="tab" type="button" aria-selected={tab === t} className={tab === t ? 'on' : ''}
                  onClick={() => { setTab(t); setError('') }}>{label}</button>
              ))}
            </nav>
            <div className="sheet-body">
              {tab === 'scan' && (
                <>
                  {isNative ? <NativeScanner onCode={onScan} count={scanned.filter((b) => b.ok).length} /> : <Scanner onCode={onScan} />}
                  {scanned.length > 0 && (
                    <ul className="scanned">
                      {scanned.map((b) => <li key={b.code} className={b.ok ? '' : 'miss'}>{b.ok ? '✓ ' : '✗ '}{b.title}</li>)}
                    </ul>
                  )}
                  {scanned.length > 0 && <button className="primary wide" type="button" onClick={onClose}>Done · {scanned.filter((b) => b.ok).length} added</button>}
                </>
              )}
              {tab === 'photo' && <PhotoPicker onCode={byIsbn} onNoCode={() => { setTab('search'); setError('No barcode in that photo. Search by the title on the cover instead.') }} />}
              {tab === 'isbn' && (
                <form className="row" onSubmit={(e) => { e.preventDefault(); byIsbn(isbn) }}>
                  <input autoFocus inputMode="numeric" placeholder="978…" value={isbn} onChange={(e) => setIsbn(e.target.value)} aria-label="ISBN" />
                  <button className="primary small" type="submit">Find</button>
                </form>
              )}
              {tab === 'search' && (
                <>
                  <form className="row" onSubmit={(e) => { e.preventDefault(); runSearch(query) }}>
                    <input autoFocus type="search" placeholder="Title, author, or both" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search" />
                    <button className="primary small" type="submit">Search</button>
                  </form>
                  {results && results.length > 0 && (
                    <ul className="results">
                      {results.map((r) => (
                        <li key={r.key}>
                          <button type="button" onClick={() => autoAdd(r)}>
                            {r.coverUrl ? <img src={r.coverUrl} alt="" loading="lazy" /> : <span className="nocover" />}
                            <span>
                              <strong>{r.title}</strong>
                              <small>{[r.author, r.year].filter(Boolean).join(' · ')}</small>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
              {busy && <p className="status">{busy}</p>}
              {error && <p className="error">{error}</p>}
              <p className="meta-note">Shelf, size and spine colour are worked out for you. Tap the book afterwards to change anything.</p>
              <button type="button" className="link manual" onClick={() => { setDraft(blank()); setError('') }}>Add it by hand instead</button>
            </div>
          </>
        )}
      </section>
    </div>
  )
}

function Confirm({ draft, setDraft, onSave, busy, error, duplicate }: {
  draft: Draft; setDraft: (d: Draft) => void; onSave: (d: Draft) => void; busy: string; error: string; duplicate: boolean
}) {
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft({ ...draft, [k]: v })
  const ready = draft.title.trim() && draft.format
  return (
    <form className="sheet-body confirm" onSubmit={(e) => { e.preventDefault(); if (ready && !busy) onSave(draft) }}>
      <div className="confirm-top">
        {draft.coverUrl ? <img src={draft.coverUrl} alt="" /> : <span className="nocover big" />}
        <div className="fields">
          <label>Title<input value={draft.title} onChange={(e) => set('title', e.target.value)} required maxLength={300} /></label>
          <label>Author<input value={draft.author} onChange={(e) => set('author', e.target.value)} maxLength={200} /></label>
        </div>
      </div>
      {duplicate && <p className="note">You already have this edition on a shelf. Adding it again makes a second copy.</p>}
      <fieldset className="formats">
        <legend>Which copy do you have? <small>This sets its real size on the shelf.</small></legend>
        {FORMATS.map(([f, label, h]) => (
          <button key={f} type="button" className={draft.format === f ? 'on' : ''} aria-pressed={draft.format === f} onClick={() => set('format', f)}>
            <span className={'spine ' + f} style={{ height: h * 6 }} />
            {label}
          </button>
        ))}
      </fieldset>
      <div className="two">
        <label>Pages<input inputMode="numeric" value={draft.pages} placeholder="320" onChange={(e) => set('pages', e.target.value.replace(/\D/g, ''))} /></label>
        <label>Shelf<select value={draft.genre} onChange={(e) => set('genre', e.target.value)}>
          {GENRES.map((g) => <option key={g}>{g}</option>)}
        </select></label>
        <label>Status<select value={draft.status} onChange={(e) => set('status', e.target.value as ReadStatus)}>
          <option value="unread">To read</option><option value="reading">Reading</option><option value="read">Read</option>
        </select></label>
      </div>
      {error && <p className="error">{error}</p>}
      <button className="primary wide" type="submit" disabled={!ready || !!busy}>
        {busy || (draft.format ? `Put the ${FORMAT_LABEL[draft.format].toLowerCase()} on the shelf` : 'Pick your copy’s format')}
      </button>
    </form>
  )
}

function Scanner({ onCode }: { onCode: (isbn: string) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [state, setState] = useState<'starting' | 'live' | 'denied' | 'none'>('starting')
  const latest = useRef(onCode)
  latest.current = onCode
  useEffect(() => {
    let stream: MediaStream | null = null
    let timer = 0
    let stopped = false
    ;(async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setState('none'); return }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false })
      } catch {
        setState('denied'); return
      }
      if (stopped) { stream.getTracks().forEach((t) => t.stop()); return }
      const v = video.current!
      v.srcObject = stream
      await v.play().catch(() => {})
      setState('live')
      const tick = async () => {
        if (stopped) return
        try {
          if (v.readyState >= 2) {
            const code = await findIsbn(v)
            if (code && !stopped) latest.current(code)
          }
        } catch { /* a frame that couldn't be read */ }
        timer = window.setTimeout(tick, 250)
      }
      tick()
    })()
    return () => { stopped = true; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()) }
  }, [])
  return (
    <div className="scanner">
      <video ref={video} playsInline muted />
      <div className="aim" />
      <p className="status">
        {state === 'starting' && 'Starting the camera…'}
        {state === 'live' && 'Point at the barcode. Keep going book after book.'}
        {state === 'denied' && 'Camera blocked. Allow camera access for this site, or use Photo or ISBN.'}
        {state === 'none' && 'This browser can’t use the camera here. Use Photo or ISBN.'}
      </p>
    </div>
  )
}

function PhotoPicker({ onCode, onNoCode }: { onCode: (isbn: string) => void; onNoCode: () => void }) {
  const [preview, setPreview] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  return (
    <div className="photo">
      <label className="drop">
        {preview ? <img src={preview} alt="Your photo" /> : <span>Take or choose a photo of the back cover</span>}
        <input type="file" accept="image/*" capture="environment" onChange={async (e) => {
          const file = e.target.files?.[0]
          if (!file) return
          setPreview(URL.createObjectURL(file))
          setBusy(true)
          try {
            const code = await findIsbn(await createImageBitmap(file))
            if (code) onCode(code)
            else onNoCode()
          } catch {
            onNoCode()
          } finally {
            setBusy(false)
          }
        }} />
      </label>
      {busy && <p className="status">Reading the barcode…</p>}
    </div>
  )
}

/** In the Android app: Google's full-screen scanner, reopened after each book until you back out. */
function NativeScanner({ onCode, count }: { onCode: (isbn: string) => Promise<void>; count: number }) {
  const [running, setRunning] = useState(false)
  const run = async () => {
    setRunning(true)
    try {
      for (;;) {
        const code = await nativeScanIsbn()
        if (!code) break
        await onCode(code)
      }
    } finally {
      setRunning(false)
    }
  }
  const started = useRef(false)
  useEffect(() => { if (!started.current) { started.current = true; run() } }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="native-scan">
      <p className="status">{running ? 'Scanning… each book is shelved as soon as its barcode is read.' : count ? 'Scan more, or tap Done.' : 'Point the camera at the barcode on the back cover.'}</p>
      <button className="primary wide" type="button" disabled={running} onClick={run}>{count ? 'Scan more books' : 'Start scanning'}</button>
    </div>
  )
}
