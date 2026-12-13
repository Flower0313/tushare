import type { MarketColorScheme } from '../theme/themeContext'

export function chartTheme(dark: boolean, marketScheme: MarketColorScheme = 'cn') {
  const red = dark ? '#ff5b6b' : '#d93042'
  const green = dark ? '#26c995' : '#00875a'
  const rise = marketScheme === 'intl' ? green : red
  const fall = marketScheme === 'intl' ? red : green

  return {
    ink: dark ? '#f5f5f7' : '#0a0a0a',
    muted: dark ? '#8e8e98' : '#606069',
    surface: dark ? '#0d0d0f' : '#ffffff',
    grid: dark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(10, 10, 10, 0.07)',
    axisLine: dark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(10, 10, 10, 0.12)',
    tooltip: dark ? 'rgba(22, 22, 25, 0.96)' : 'rgba(255, 255, 255, 0.98)',
    tooltipBorder: dark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(10, 10, 10, 0.14)',
    pointerLine: dark ? 'rgba(255, 255, 255, 0.35)' : 'rgba(10, 10, 10, 0.35)',
    pointerLabelBg: dark ? '#26262c' : '#141417',
    pointerLabelInk: '#ffffff',
    zoomTrack: dark ? '#141417' : '#f1f1f4',
    zoomFiller: dark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(10, 10, 10, 0.08)',
    zoomHandle: dark ? '#d4d4dc' : '#262629',
    // OKX high-contrast institutional series ramp: crisp white/black lead + clean data hues.
    palette: dark
      ? ['#f5f5f7', '#2dd4a0', '#f5bc4e', '#78b7ff', '#ff6b78', '#b692f6']
      : ['#0a0a0a', '#00875a', '#c97a00', '#1659b8', '#d93042', '#6d3fd4'],
    maColors: dark ? ['#f5bc4e', '#78b7ff', '#b692f6'] : ['#c97a00', '#1659b8', '#6d3fd4'],
    rise,
    fall,
    riseSoft: marketScheme === 'intl'
      ? (dark ? 'rgba(38, 201, 149, 0.42)' : 'rgba(0, 135, 90, 0.36)')
      : (dark ? 'rgba(255, 91, 107, 0.42)' : 'rgba(217, 48, 66, 0.36)'),
    fallSoft: marketScheme === 'intl'
      ? (dark ? 'rgba(255, 91, 107, 0.42)' : 'rgba(217, 48, 66, 0.36)')
      : (dark ? 'rgba(38, 201, 149, 0.42)' : 'rgba(0, 135, 90, 0.36)'),
    areaStart: dark ? 'rgba(245, 245, 247, 0.16)' : 'rgba(10, 10, 10, 0.10)',
    areaEnd: dark ? 'rgba(245, 245, 247, 0.00)' : 'rgba(10, 10, 10, 0.00)',
  }
}
