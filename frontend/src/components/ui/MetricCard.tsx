import type { ReactNode } from 'react'
import { Sparkline } from './Sparkline'

interface MetricCardProps {
  label: string
  value: ReactNode
  hint?: ReactNode
  delta?: string
  deltaTone?: 'rise' | 'fall' | 'neutral'
  tone?: 'default' | 'danger' | 'success'
  sparkline?: number[]
}

/**
 * Institutional KPI anchor: crisp label, large tabular numeral, optional delta
 * capsule and inline sparkline.
 */
export function MetricCard({
  label,
  value,
  hint,
  delta,
  deltaTone = 'neutral',
  tone = 'default',
  sparkline,
}: MetricCardProps) {
  return (
    <div className={`metric-card${tone !== 'default' ? ` metric-card--${tone}` : ''}`}>
      <div className="metric-card__top">
        <span className="metric-card__label">{label}</span>
        {delta && (
          <span className={`metric-card__delta${deltaTone !== 'neutral' ? ` metric-card__delta--${deltaTone}` : ''}`}>
            {delta}
          </span>
        )}
      </div>
      <div className="metric-card__body">
        <strong className="metric-card__value">{value}</strong>
        {sparkline && sparkline.length >= 2 && <Sparkline values={sparkline} tone={deltaTone} />}
      </div>
      {hint && <span className="metric-card__hint">{hint}</span>}
    </div>
  )
}
