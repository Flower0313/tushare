import { createContext } from 'react'

export type ThemeMode = 'light' | 'dark' | 'system'
export type EffectiveTheme = 'light' | 'dark'
/** 'cn' = 红涨绿跌 (A-share default), 'intl' = 绿涨红跌 (international). */
export type MarketColorScheme = 'cn' | 'intl'

export interface ThemeContextValue {
  mode: ThemeMode
  effectiveTheme: EffectiveTheme
  setMode: (mode: ThemeMode) => void
  marketScheme: MarketColorScheme
  setMarketScheme: (scheme: MarketColorScheme) => void
}

export const ThemeContext = createContext<ThemeContextValue | null>(null)
export const THEME_STORAGE_KEY = 'tushare-platform-theme'
export const MARKET_SCHEME_STORAGE_KEY = 'tushare-platform-market-scheme'
