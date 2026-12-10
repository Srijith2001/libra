import type { Arrangement, GroupBy, SortBy } from '../scene/layout'

const GROUPS: [GroupBy, string][] = [['genre', 'Genre'], ['author', 'Author A–Z'], ['status', 'Reading status'], ['format', 'Format'], ['none', 'Nothing']]
const SORTS: [SortBy, string][] = [
  ['custom', 'My order'], ['author', 'Author'], ['title', 'Title'], ['year', 'Year'], ['added', 'Date added'], ['height', 'Height'], ['colour', 'Colour'],
]

export default function ArrangePanel({ value, onChange, onClose }: {
  value: Arrangement; onChange: (a: Arrangement) => void; onClose: () => void
}) {
  return (
    <aside className="card arrange" aria-label="Arrange shelves">
      <button className="close" type="button" aria-label="Close" onClick={onClose}>×</button>
      <h2>Arrange</h2>
      <p className="label">Shelves by</p>
      <div className="chips">
        {GROUPS.map(([g, label]) => (
          <button key={g} type="button" className={value.groupBy === g ? 'on' : ''} aria-pressed={value.groupBy === g}
            onClick={() => onChange({ ...value, groupBy: g })}>{label}</button>
        ))}
      </div>
      <p className="label">Within a shelf</p>
      <div className="chips">
        {SORTS.map(([s, label]) => (
          <button key={s} type="button" className={value.sortBy === s ? 'on' : ''} aria-pressed={value.sortBy === s}
            onClick={() => onChange({ ...value, sortBy: s })}>{label}</button>
        ))}
      </div>
      <p className="meta">“My order” is the order you set with Move on a book.</p>
    </aside>
  )
}
