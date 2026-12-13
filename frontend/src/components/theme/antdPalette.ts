import type { EffectiveTheme } from './themeContext'

// sRGB equivalents of tokens.css. Ant Design performs color arithmetic on these
// values; CSS variables and OKLCH strings are parsed as black by its color library.
// `accent` drives text, icons and links; `solid` drives filled controls — in dark
// mode the filled indigo is deliberately calmer than the status green.
const palettes = {
  light: {
    paper: '#f3f5fb', raised: '#ffffff', elevated: '#ffffff', subtle: '#f0f3fb', muted: '#e5eaf6',
    hover: '#e9edfc', ink: '#11192f', secondary: '#384565', quiet: '#596781',
    border: '#dfe4f0', borderStrong: '#c3cce0',
    accent: '#354fe2', accentHover: '#2238b4', solid: '#354fe2', solidHover: '#2238b4',
    accentInk: '#ffffff', active: '#e8edff',
    warning: '#8a5a12', error: '#b02a24', info: '#3d617f',
    warningSoft: '#fbf1dd', errorSoft: '#fbeceb', infoSoft: '#eaf1f7', successSoft: '#ddf8f1',
  },
  dark: {
    paper: '#090f20', raised: '#111a30', elevated: '#192440', subtle: '#0e162b', muted: '#202b48',
    hover: '#1d2944', ink: '#eff4ff', secondary: '#c2cee9', quiet: '#9daed1',
    border: '#293653', borderStrong: '#46557a',
    accent: '#9fb6ff', accentHover: '#bbcaff', solid: '#435be1', solidHover: '#354bc4',
    accentInk: '#ffffff', active: '#1c305d',
    warning: '#e0a44c', error: '#f0837a', info: '#8bb2d4',
    warningSoft: '#2a2114', errorSoft: '#2d1a19', infoSoft: '#16222c', successSoft: '#16281d',
  },
} satisfies Record<EffectiveTheme, Record<string, string>>

export const antdPalette = (mode: EffectiveTheme) => palettes[mode]
