interface SparklineProps {
  values: number[]
  tone?: 'rise' | 'fall' | 'neutral'
}

/** Lightweight inline SVG trend line for KPI cards. */
export function Sparkline({ values, tone = 'neutral' }: SparklineProps) {
  if (values.length < 2) return null
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const width = 68
  const height = 26
  const pad = 2
  const points = values.map((val, idx) => {
    const x = (idx / (values.length - 1)) * width
    const y = height - pad - ((val - min) / span) * (height - pad * 2)
    return `${x.toFixed(1)},${y.toFixed(1)}`
  })
  const stroke =
    tone === 'rise'
      ? 'var(--color-market-rise)'
      : tone === 'fall'
        ? 'var(--color-market-fall)'
        : 'var(--text-primary)'

  return (
    <svg className="sparkline" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points.join(' ')}
      />
    </svg>
  )
}
