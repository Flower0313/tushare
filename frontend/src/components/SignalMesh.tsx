// Decorative surface only. No synthetic time series or market values.
const paths = Array.from({ length: 56 }, (_, i) => {
  const t = i / 55
  return `M-20 ${191 - 93*t} C 125 ${105 + 150*t} 175 ${235 - 320*t} 320 ${126 - 21*t}
    S 485 ${-98 + 445*t} 640 ${85 - 57*t} S 780 ${224 - 100*t} 870 ${138 - 100*t}`
})

export function SignalMesh() {
  return <svg className="signal-mesh" viewBox="0 0 800 245" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <linearGradient id="spectrum">
        <stop stopColor="#436cff" stopOpacity="0"/>
        <stop offset=".36" stopColor="#487aff"/>
        <stop offset=".56" stopColor="#61faff"/>
        <stop offset=".78" stopColor="#979aff"/>
        <stop offset="1" stopColor="#a969ff"/>
      </linearGradient>
      <pattern id="lattice" width="18" height="18" patternUnits="userSpaceOnUse">
        <circle cx="2" cy="2" r=".8" fill="#a9d8ff" opacity=".28"/>
      </pattern>
    </defs>
    <rect width="800" height="245" fill="url(#lattice)" />
    <g fill="none" stroke="url(#spectrum)">
      {paths.map((d, i) => <path key={i} d={d} strokeWidth={i % 8 ? .85 : 1.3}
        strokeDasharray={i % 4 === 0 ? '1 4' : undefined} opacity={.52 + .4*Math.cos(i*.27)} />)}
    </g>
    {[0, 12, 28, 39, 55].map((i) => <path key={i} d={paths[i]} fill="none" stroke="url(#spectrum)"
      strokeWidth="4" strokeDasharray="0.2 131" strokeLinecap="round" />)}
  </svg>
}
