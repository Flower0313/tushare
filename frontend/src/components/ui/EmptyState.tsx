import type { ReactNode } from 'react'

interface EmptyStateProps {
  title: string
  description?: string
  action?: ReactNode
  /** Wrap the state in its own card; use when it replaces a table or panel body. */
  framed?: boolean
}

/**
 * One empty state for the whole product. The illustration is authored, single-weight
 * and monochrome — no vendor tray graphic, so every page reads the same way.
 */
export function EmptyState({ title, description, action, framed = false }: EmptyStateProps) {
  return (
    <div className={framed ? 'empty-state empty-state--framed' : 'empty-state'}>
      <span className="empty-state__art" aria-hidden="true">
        <svg width="76" height="54" viewBox="0 0 76 54" fill="none" role="presentation">
          <rect x="5.6" y="5.6" width="64.8" height="42.8" rx="8" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.2" />
          <path d="M15 20h46M15 29h30" stroke="currentColor" strokeOpacity="0.3" strokeWidth="1.2" strokeLinecap="round" />
          <rect x="15" y="36.5" width="20" height="3.4" rx="1.7" fill="currentColor" fillOpacity="0.16" />
          <circle cx="60" cy="38" r="2.6" fill="var(--accent)" />
        </svg>
      </span>
      <strong className="empty-state__title">{title}</strong>
      {description && <p className="empty-state__body">{description}</p>}
      {action && <div className="empty-state__actions">{action}</div>}
    </div>
  )
}
