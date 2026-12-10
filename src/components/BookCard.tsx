import { useEffect, useState } from 'react'
import { type Book, bookSize, type Format, FORMAT_LABEL, GENRES, type ReadStatus } from '../lib/books'

const STATUSES: [ReadStatus, string][] = [['unread', 'To read'], ['reading', 'Reading'], ['read', 'Read']]

export default function BookCard({ book, editable, onClose, onChange, onMove, onRemove }: {
  book: Book
  editable: boolean
  onClose: () => void
  onChange: (patch: Partial<Book>) => void
  onMove: (dir: -1 | 1) => void
  onRemove: () => void
}) {
  const [notes, setNotes] = useState(book.notes ?? '')
  const [confirming, setConfirming] = useState(false)
  useEffect(() => { setNotes(book.notes ?? ''); setConfirming(false) }, [book.id, book.notes])
  const size = bookSize(book)
  const status = book.status ?? 'unread'
  return (
    <aside className="card" aria-live="polite">
      <button className="close" type="button" aria-label="Close" onClick={onClose}>×</button>
      <div className="card-top">
        {book.coverUrl && <img src={book.coverUrl} alt="" />}
        <div>
          <h2>{book.title}</h2>
          <p>{[book.author, book.year].filter(Boolean).join(' · ')}</p>
          <p className="meta">
            {FORMAT_LABEL[book.format]} · {book.pages} pages · {size.height}″ × {size.thickness.toFixed(2)}″ spine
          </p>
        </div>
      </div>
      {editable ? (
        <>
          <div className="seg" role="group" aria-label="Reading status">
            {STATUSES.map(([s, label]) => (
              <button key={s} type="button" className={status === s ? 'on' : ''} aria-pressed={status === s} onClick={() => onChange({ status: s })}>{label}</button>
            ))}
          </div>
          <div className="two">
            <label>Shelf<select value={book.genre} onChange={(e) => onChange({ genre: e.target.value })}>
              {[...new Set([...GENRES, book.genre])].map((g) => <option key={g}>{g}</option>)}
            </select></label>
            <label>Format<select value={book.format} onChange={(e) => onChange({ format: e.target.value as Format })}>
              {(Object.keys(FORMAT_LABEL) as Format[]).map((f) => <option key={f} value={f}>{FORMAT_LABEL[f]}</option>)}
            </select></label>
          </div>
          <label className="notes">Notes
            <textarea rows={2} value={notes} maxLength={2000} placeholder="Where you bought it, who lent it, a favourite line…"
              onChange={(e) => setNotes(e.target.value)} onBlur={() => notes !== (book.notes ?? '') && onChange({ notes })} />
          </label>
          <div className="card-actions">
            <button type="button" onClick={() => onMove(-1)} aria-label="Move left on the shelf">◀ Move</button>
            <button type="button" onClick={() => onMove(1)} aria-label="Move right on the shelf">Move ▶</button>
            {confirming ? (
              <button type="button" className="danger" onClick={onRemove}>Tap again to remove</button>
            ) : (
              <button type="button" className="quiet" onClick={() => setConfirming(true)}>Remove</button>
            )}
          </div>
        </>
      ) : (
        <p className="meta sample">Sample book. Add your own and these make way.</p>
      )}
    </aside>
  )
}
