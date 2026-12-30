import { usePresence, useRoll } from '../lib/motion'

// For dialogs: renders children(value, open) until the closing transition ends.
export function Presence({ value, children }) {
  const shown = usePresence(value)
  return shown.value ? children(shown.value, shown.open) : null
}

// Mounts its children with an opening transition and removes them after closing.
export function Appear({ when, className = 'fold', children }) {
  const { open, value } = usePresence(when ? children : null)
  if (!value) return null
  return <div className={className} data-open={open} inert={!open}><div>{value}</div></div>
}

const plain = value => value.toLocaleString('cs-CZ')

// Screen readers get the final number once, not every frame.
export function RollingNumber({ value, format = plain }) {
  const node = useRoll(value, format)
  return (
    <data className="rolling-number" value={value}>
      <data aria-hidden="true" ref={node}>{format(value)}</data>
      <data className="sr-only">{format(value)}</data>
    </data>
  )
}
