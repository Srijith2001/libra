import { useEffect, useState } from 'react'
import { type Book, bookSize, type Format, FORMAT_LABEL, GENRES } from '../lib/books'
import { Cover } from './AddBookSheet'
import Icon from './Icon'
import { STATUS_OPTIONS } from './status'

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
  const [details, setDetails] = useState(false)
  useEffect(() => { setNotes(book.notes ?? ''); setConfirming(false) }, [book.id, book.notes])
  const size = bookSize(book)
  const status = book.status ?? 'unread'
  return (
    <aside className="sheet book-sheet" aria-label={book.title}>
      <div className="grip" />
      <button type="button" className="icon-btn corner" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
      <div className="book-hero">
        <Cover url={book.coverUrl} title={book.title} />
        <div className="book-hero-text">
          <h3>{book.title}</h3>
          <p className="muted">{[book.author, book.year].filter(Boolean).join(' · ')}</p>
          <div className="chips">
            <span className="chip">{book.genre}</span>
            <span className="chip">{FORMAT_LABEL[book.format]}</span>
            <span className="chip">{book.pages} pp · {size.height}″</span>
          </div>
        </div>
      </div>

      {!editable ? (
        <p className="note">This is a sample book. Sign in and add your own; the samples step aside.</p>
      ) : confirming ? (
        <div className="confirm-delete">
          <p>Remove <strong>{book.title}</strong> from your library?</p>
          <div className="cta-row">
            <button type="button" className="cta ghost" onClick={() => setConfirming(false)}>Keep it</button>
            <button type="button" className="cta danger" onClick={onRemove}><Icon name="trash" size={18} /> Remove</button>
          </div>
        </div>
      ) : (
        <>
          <div className="segmented" role="group" aria-label="Reading status">
            {STATUS_OPTIONS.map(([s, label, icon]) => (
              <button key={s} type="button" className={status === s ? 'on' : ''} aria-pressed={status === s} onClick={() => onChange({ status: s })}>
                <Icon name={icon} size={18} />{label}
              </button>
            ))}
          </div>

          {details && (
            <div className="details">
              <div className="grid2">
                <label className="field-label">Shelf<select className="field" value={book.genre} onChange={(e) => onChange({ genre: e.target.value })}>
                  {[...new Set([...GENRES, book.genre])].map((g) => <option key={g}>{g}</option>)}
                </select></label>
                <label className="field-label">Format<select className="field" value={book.format} onChange={(e) => onChange({ format: e.target.value as Format })}>
                  {(Object.keys(FORMAT_LABEL) as Format[]).map((f) => <option key={f} value={f}>{FORMAT_LABEL[f]}</option>)}
                </select></label>
              </div>
              <label className="field-label">Notes
                <textarea className="field" rows={2} value={notes} maxLength={2000} placeholder="Where you got it, who lent it, a line you loved…"
                  onChange={(e) => setNotes(e.target.value)} onBlur={() => notes !== (book.notes ?? '') && onChange({ notes })} />
              </label>
            </div>
          )}

          <div className="action-bar">
            <button type="button" className="action" onClick={() => onMove(-1)} aria-label="Move left on the shelf"><Icon name="left" /><span>Move</span></button>
            <button type="button" className="action" onClick={() => onMove(1)} aria-label="Move right on the shelf"><Icon name="right" /><span>Move</span></button>
            <button type="button" className={details ? 'action on' : 'action'} onClick={() => setDetails(!details)}><Icon name="edit" /><span>Edit</span></button>
            <button type="button" className="action danger" onClick={() => setConfirming(true)}><Icon name="trash" /><span>Remove</span></button>
          </div>
        </>
      )}
    </aside>
  )
}
