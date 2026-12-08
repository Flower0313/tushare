import type { ReactNode } from 'react'

interface MetricCardProps {
  label: string
  value: ReactNode
  hint?: ReactNode
}

/**
 * KPI anchor: one label, one large tabular number. The number carries the weight;
 * the label stays quiet so a row of cards reads as a single instrument panel.
 */
export function MetricCard({ label, value, hint }: MetricCardProps) {
  return (
    <div className="metric-card">
      <span className="metric-card__label">{label}</span>
      <strong className="metric-card__value">{value}</strong>
      {hint && <span className="metric-card__hint">{hint}</span>}
    </div>
  )
}
