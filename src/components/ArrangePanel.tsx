import type { Arrangement, GroupBy, SortBy } from '../scene/layout'
import Icon from './Icon'

const GROUPS: [GroupBy, string][] = [['genre', 'Genre'], ['author', 'Author A–Z'], ['status', 'Reading status'], ['format', 'Format'], ['none', 'One long shelf']]
const SORTS: [SortBy, string][] = [
  ['custom', 'My order'], ['author', 'Author'], ['title', 'Title'], ['year', 'Year'], ['added', 'Recently added'], ['height', 'Height'], ['colour', 'Colour'],
]

export default function ArrangePanel({ value, onChange, onClose }: {
  value: Arrangement; onChange: (a: Arrangement) => void; onClose: () => void
}) {
  return (
    <aside className="sheet" aria-label="Arrange shelves">
      <div className="grip" />
      <header className="sheet-head">
        <span className="icon-gap" />
        <h2>Arrange</h2>
        <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
      </header>
      <div className="sheet-body">
        <p className="section-label">Shelves by</p>
        <div className="pills">
          {GROUPS.map(([g, label]) => (
            <button key={g} type="button" className={value.groupBy === g ? 'pill on' : 'pill'} aria-pressed={value.groupBy === g}
              onClick={() => onChange({ ...value, groupBy: g })}>{label}</button>
          ))}
        </div>
        <p className="section-label">Within a shelf</p>
        <div className="pills">
          {SORTS.map(([s, label]) => (
            <button key={s} type="button" className={value.sortBy === s ? 'pill on' : 'pill'} aria-pressed={value.sortBy === s}
              onClick={() => onChange({ ...value, sortBy: s })}>{label}</button>
          ))}
        </div>
        <p className="muted small">“My order” follows how you moved books with ◀ ▶.</p>
      </div>
    </aside>
  )
}
