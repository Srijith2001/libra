import { useEffect, useRef, useState } from 'react'
import { type Book, type Format, FORMAT_LABEL, GENRES, type ReadStatus } from '../lib/books'
import { findIsbn } from '../lib/barcode'
import { normalizeIsbn } from '../lib/isbn'
import { addBook } from '../lib/library'
import { type Found, lookupIsbn, searchBooks } from '../lib/lookup'
import { isNative, nativeScanIsbn } from '../lib/native'
import { inkFor, spineColorFromCover } from '../lib/spineColor'
import Icon from './Icon'
import { STATUS_OPTIONS } from './status'

interface Draft {
  title: string; author: string; pages: string; year?: number; isbn?: string; coverUrl?: string
  genre: string; format: Format
}
type Step =
  | { kind: 'start' }
  | { kind: 'camera' } // live camera on the website
  | { kind: 'isbn' }
  | { kind: 'results'; items: Found[] }
  | { kind: 'review'; draft: Draft; manual?: boolean }
  | { kind: 'added'; title: string; genre: string }

const blank = (isbn?: string): Draft => ({ title: '', author: '', pages: '', genre: 'Unsorted', format: 'paperback', isbn })
const toDraft = (f: Found): Draft => ({
  title: f.title, author: f.author, pages: f.pages ? String(f.pages) : '', year: f.year, isbn: f.isbn,
  coverUrl: f.coverUrl, genre: f.genre, format: f.format,
})

export default function AddBookSheet({ uid, books, onClose, onAdded }: {
  uid: string
  books: Book[]
  onClose: () => void
  onAdded: (id: string, title: string, saved: Promise<void>, keepOpen: boolean) => void
}) {
  const [step, setStep] = useState<Step>({ kind: 'start' })
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [isbn, setIsbn] = useState('')
  const lastWasScan = useRef(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const byIsbn = async (raw: string) => {
    const code = normalizeIsbn(raw)
    if (!code) { setError('That isn’t a valid ISBN. It’s the 10 or 13 digits printed by the barcode.'); return }
    setError(''); setBusy('Finding your book…')
    const found = await lookupIsbn(code)
    setBusy('')
    if (found) setStep({ kind: 'review', draft: toDraft(found) })
    else { setStep({ kind: 'review', draft: blank(code), manual: true }); setError('This ISBN isn’t in the online catalogues yet. Add the title and it still goes on your shelf.') }
  }

  const scan = async () => {
    setError('')
    lastWasScan.current = true
    if (!isNative) { setStep({ kind: 'camera' }); return }
    try {
      const code = await nativeScanIsbn()
      if (code) await byIsbn(code)
    } catch (e) {
      setError('The scanner couldn’t start: ' + (e as Error).message)
    }
  }

  const search = async (q: string) => {
    if (!q.trim()) return
    lastWasScan.current = false
    setError(''); setBusy('Searching…')
    const items = await searchBooks(q)
    setBusy('')
    if (items.length) setStep({ kind: 'results', items })
    else setError('Nothing found. Check the spelling, or scan the barcode instead.')
  }

  const save = async (d: Draft, status: ReadStatus) => {
    setBusy('Shelving…')
    try {
      const spineColor = await spineColorFromCover(d.coverUrl, d.title + d.author)
      const fonts: Book['font'][] = ['serif', 'sans', 'condensed']
      const { id, saved } = addBook(uid, {
        title: d.title.trim(), author: d.author.trim(), pages: Math.max(24, Math.min(3000, Number(d.pages) || 320)),
        format: d.format, genre: d.genre, spineColor, textColor: inkFor(spineColor),
        font: fonts[d.title.length % 3], isbn: d.isbn, year: d.year, coverUrl: d.coverUrl, status,
      })
      onAdded(id, d.title.trim(), saved, true)
      setStep({ kind: 'added', title: d.title.trim(), genre: d.genre })
    } catch (e) {
      setError('Couldn’t save: ' + (e as Error).message)
    } finally {
      setBusy('')
    }
  }

  const back = step.kind === 'start' || step.kind === 'added' ? null : () => { setStep({ kind: 'start' }); setError('') }

  return (
    <div className="scrim" onClick={onClose}>
      <section className="sheet" role="dialog" aria-modal="true" aria-label="Add a book" onClick={(e) => e.stopPropagation()}>
        <div className="grip" />
        <header className="sheet-head">
          {back ? <button type="button" className="icon-btn" aria-label="Back" onClick={back}><Icon name="back" /></button> : <span className="icon-gap" />}
          <h2>{step.kind === 'review' ? 'Your copy' : step.kind === 'added' ? 'On your shelf' : 'Add a book'}</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
        </header>

        {step.kind === 'start' && (
          <div className="sheet-body">
            <button type="button" className="hero-tile" onClick={scan} disabled={!!busy}>
              <span className="hero-icon"><Icon name="scan" size={30} /></span>
              <span><strong>Scan the barcode</strong><small>On the back cover. We fill in everything else.</small></span>
            </button>
            <div className="tile-row">
              <PhotoTile onCode={(c) => { lastWasScan.current = true; byIsbn(c) }} onMiss={() => setError('No barcode in that photo. Try again closer, or search by title below.')} />
              <button type="button" className="tile" onClick={() => { setStep({ kind: 'isbn' }); setError('') }}>
                <Icon name="hash" size={24} /><span>Type ISBN</span>
              </button>
            </div>
            <form className="search-field" onSubmit={(e) => { e.preventDefault(); search(query) }}>
              <Icon name="search" size={18} />
              <input type="search" placeholder="Or search by title or author" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search by title or author" />
            </form>
            <Status busy={busy} error={error} />
          </div>
        )}

        {step.kind === 'camera' && (
          <div className="sheet-body">
            <Scanner onCode={(c) => byIsbn(c)} />
            <Status busy={busy} error={error} />
          </div>
        )}

        {step.kind === 'isbn' && (
          <form className="sheet-body" onSubmit={(e) => { e.preventDefault(); byIsbn(isbn) }}>
            <label className="field-label" htmlFor="isbn">ISBN</label>
            <input id="isbn" className="field big" autoFocus inputMode="numeric" placeholder="978…" value={isbn} onChange={(e) => setIsbn(e.target.value)} />
            <button className="cta" type="submit" disabled={!!busy}>Find book</button>
            <Status busy={busy} error={error} />
          </form>
        )}

        {step.kind === 'results' && (
          <div className="sheet-body">
            <ul className="results">
              {step.items.map((r) => (
                <li key={r.key}>
                  <button type="button" onClick={() => setStep({ kind: 'review', draft: toDraft(r) })}>
                    <Cover url={r.coverUrl} title={r.title} small />
                    <span><strong>{r.title}</strong><small>{[r.author, r.year].filter(Boolean).join(' · ')}</small></span>
                    <Icon name="right" size={18} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {step.kind === 'review' && (
          <Review draft={step.draft} manual={step.manual} busy={busy} error={error}
            duplicate={!!step.draft.isbn && books.some((b) => b.isbn === step.draft.isbn)}
            onChange={(draft) => setStep({ ...step, draft })} onSave={save} />
        )}

        {step.kind === 'added' && (
          <div className="sheet-body added">
            <div className="added-mark"><Icon name="check" size={30} /></div>
            <p className="added-title">{step.title}</p>
            <p className="muted">is on your {step.genre} shelf.</p>
            <div className="cta-row">
              <button type="button" className="cta ghost" onClick={onClose}>Done</button>
              <button type="button" className="cta" onClick={() => { setStep({ kind: 'start' }); if (lastWasScan.current) scan() }}>
                {lastWasScan.current ? 'Scan next book' : 'Add another'}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}

function Status({ busy, error }: { busy: string; error: string }) {
  if (busy) return <p className="status"><span className="spinner" />{busy}</p>
  if (error) return <p className="error">{error}</p>
  return null
}

export function Cover({ url, title, small }: { url?: string; title: string; small?: boolean }) {
  const [broken, setBroken] = useState(false)
  return url && !broken
    ? <img className={small ? 'cover sm' : 'cover'} src={url} alt="" onError={() => setBroken(true)} />
    : <span className={small ? 'cover sm blank' : 'cover blank'}>{title.slice(0, 1)}</span>
}

function Review({ draft, manual, busy, error, duplicate, onChange, onSave }: {
  draft: Draft; manual?: boolean; busy: string; error: string; duplicate: boolean
  onChange: (d: Draft) => void; onSave: (d: Draft, s: ReadStatus) => void
}) {
  const [editing, setEditing] = useState(!!manual)
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => onChange({ ...draft, [k]: v })
  const ready = draft.title.trim().length > 0 && !busy
  return (
    <div className="sheet-body">
      <div className="book-hero">
        <Cover url={draft.coverUrl} title={draft.title || '?'} />
        <div className="book-hero-text">
          {editing ? (
            <>
              <input className="field" placeholder="Title" value={draft.title} onChange={(e) => set('title', e.target.value)} maxLength={300} autoFocus={manual} />
              <input className="field" placeholder="Author" value={draft.author} onChange={(e) => set('author', e.target.value)} maxLength={200} />
            </>
          ) : (
            <>
              <h3>{draft.title}</h3>
              <p className="muted">{[draft.author, draft.year].filter(Boolean).join(' · ')}</p>
            </>
          )}
          <div className="chips">
            <span className="chip">{draft.genre}</span>
            <span className="chip">{FORMAT_LABEL[draft.format]}</span>
            {draft.pages && <span className="chip">{draft.pages} pages</span>}
          </div>
          {!editing && <button type="button" className="text-btn" onClick={() => setEditing(true)}><Icon name="edit" size={16} /> Change details</button>}
        </div>
      </div>
      {editing && (
        <div className="grid3">
          <label className="field-label">Shelf<select className="field" value={draft.genre} onChange={(e) => set('genre', e.target.value)}>
            {[...new Set([...GENRES, draft.genre])].map((g) => <option key={g}>{g}</option>)}
          </select></label>
          <label className="field-label">Format<select className="field" value={draft.format} onChange={(e) => set('format', e.target.value as Format)}>
            {(Object.keys(FORMAT_LABEL) as Format[]).map((f) => <option key={f} value={f}>{FORMAT_LABEL[f]}</option>)}
          </select></label>
          <label className="field-label">Pages<input className="field" inputMode="numeric" value={draft.pages} placeholder="320" onChange={(e) => set('pages', e.target.value.replace(/\D/g, ''))} /></label>
        </div>
      )}
      {duplicate && <p className="note">This edition is already on your shelves. Saving adds a second copy.</p>}
      <p className="section-label">Where are you with it?</p>
      <div className="status-tiles">
        {STATUS_OPTIONS.map(([s, label, icon, hint]) => (
          <button key={s} type="button" className="status-tile" disabled={!ready} onClick={() => onSave(draft, s)}>
            <Icon name={icon} size={24} />
            <strong>{label}</strong>
            <small>{hint}</small>
          </button>
        ))}
      </div>
      <Status busy={busy} error={error} />
    </div>
  )
}

/** Website only: a live camera view that reads the first book barcode it sees. */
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
            if (code && !stopped) { stopped = true; navigator.vibrate?.(60); latest.current(code); return }
          }
        } catch { /* unreadable frame */ }
        timer = window.setTimeout(tick, 220)
      }
      tick()
    })()
    return () => { stopped = true; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()) }
  }, [])
  return (
    <div className="scanner">
      <video ref={video} playsInline muted />
      <div className="aim" />
      <p className="scanner-hint">
        {state === 'starting' && 'Starting the camera…'}
        {state === 'live' && 'Line up the barcode inside the frame'}
        {state === 'denied' && 'Camera blocked. Allow camera access, or use Photo or ISBN.'}
        {state === 'none' && 'No camera here. Use Photo or ISBN.'}
      </p>
    </div>
  )
}

function PhotoTile({ onCode, onMiss }: { onCode: (isbn: string) => void; onMiss: () => void }) {
  const [busy, setBusy] = useState(false)
  return (
    <label className="tile">
      <Icon name="camera" size={24} /><span>{busy ? 'Reading…' : 'Photo'}</span>
      <input type="file" accept="image/*" capture="environment" onChange={async (e) => {
        const file = e.target.files?.[0]
        e.target.value = ''
        if (!file) return
        setBusy(true)
        try {
          const code = await findIsbn(await createImageBitmap(file))
          if (code) onCode(code); else onMiss()
        } catch { onMiss() } finally { setBusy(false) }
      }} />
    </label>
  )
}
