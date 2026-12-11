import type { RefObject } from 'react'
import type { CameraApi } from '../scene/LibraryScene'

const STEP = Math.PI / 7.5 // one shelf column

export default function ViewControls({ api }: { api: RefObject<CameraApi | null> }) {
  const b = (label: string, title: string, run: () => void, cls = '') => (
    <button type="button" className={cls} aria-label={title} title={title} onClick={run}>{label}</button>
  )
  return (
    <div className="view-controls" role="toolbar" aria-label="View">
      <div className="pad">
        {b('▲', 'Look up', () => api.current?.turn(0, 0.22), 'up')}
        {b('◀', 'Turn left', () => api.current?.turn(STEP, 0), 'left')}
        {b('◎', 'Back to the start', () => api.current?.recenter(), 'mid')}
        {b('▶', 'Turn right', () => api.current?.turn(-STEP, 0), 'right')}
        {b('▼', 'Look down', () => api.current?.turn(0, -0.22), 'down')}
      </div>
      <div className="zoom">
        {b('+', 'Zoom in', () => api.current?.zoom(0.8))}
        {b('−', 'Zoom out', () => api.current?.zoom(1.25))}
      </div>
    </div>
  )
}
