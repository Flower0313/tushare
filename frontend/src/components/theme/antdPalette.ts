import type { EffectiveTheme } from './themeContext'

// sRGB equivalents of tokens.css. Ant Design performs color arithmetic on these
// values; CSS variables and OKLCH strings are parsed as black by its color library.
// `accent` drives text, icons and links; `solid` drives filled controls — in dark
// mode the filled emerald is deliberately calmer than the status green.
const palettes = {
  light: {
    paper: '#f6f8f7', raised: '#ffffff', elevated: '#ffffff', subtle: '#f2f5f3', muted: '#e9eee9',
    hover: '#eef2ef', ink: '#101512', secondary: '#39413b', quiet: '#697469',
    border: '#e0e6e1', borderStrong: '#cfd7d1',
    accent: '#157a4a', accentHover: '#0f6440', solid: '#157a4a', solidHover: '#0f6440',
    accentInk: '#ffffff', active: '#e7f4ec',
    warning: '#8a5a12', error: '#b02a24', info: '#3d617f',
    warningSoft: '#fbf1dd', errorSoft: '#fbeceb', infoSoft: '#eaf1f7', successSoft: '#e7f4ec',
  },
  dark: {
    paper: '#0c100d', raised: '#151a16', elevated: '#1c221d', subtle: '#111511', muted: '#1f2620',
    hover: '#1b211c', ink: '#ecf0ed', secondary: '#b7c0ba', quiet: '#8a938c',
    border: '#2b332d', borderStrong: '#3a453d',
    accent: '#5cc088', accentHover: '#74d29c', solid: '#2f855a', solidHover: '#36946a',
    accentInk: '#ffffff', active: '#172a1f',
    warning: '#e0a44c', error: '#f0837a', info: '#8bb2d4',
    warningSoft: '#2a2114', errorSoft: '#2d1a19', infoSoft: '#16222c', successSoft: '#16281d',
  },
} satisfies Record<EffectiveTheme, Record<string, string>>

export const antdPalette = (mode: EffectiveTheme) => palettes[mode]
