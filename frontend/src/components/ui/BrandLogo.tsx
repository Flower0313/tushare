interface BrandLogoProps {
  className?: string
  size?: number
}

/**
 * Geometric 7-band architectural emblem vectorized from the brand mark.
 * Uses `currentColor` so it adapts automatically to OKX dark (#f5f5f7) and light (#0a0a0a).
 */
export function BrandLogo({ className = 'header-brand__mark', size = 24 }: BrandLogoProps) {
  const height = Math.round((size * 690) / 784)
  return (
    <svg
      className={className}
      width={size}
      height={height}
      viewBox="0 0 784 690"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M0 0H784V35H588V88H80V35H0Z" />
      <path d="M0 108H720V143H648V196H456V143H280V196H80V143H0Z" />
      <path d="M0 218H652V307H476V252H280V307H80V252H0Z" />
      <path d="M0 327H580V415H80V362H0Z" />
      <path d="M0 436H436V471H280V524H80V471H0Z" />
      <path d="M0 546H360V580H280V631H80V580H0Z" />
      <rect x="408" y="546" width="64" height="85" />
      <path d="M524 546H588V598H720V546H784V631H524Z" />
      <rect x="0" y="655" width="784" height="35" />
    </svg>
  )
}
