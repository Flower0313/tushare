import { ConfigProvider, theme as antdTheme } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  MARKET_SCHEME_STORAGE_KEY,
  THEME_STORAGE_KEY,
  ThemeContext,
  type EffectiveTheme,
  type MarketColorScheme,
  type ThemeContextValue,
  type ThemeMode,
} from './themeContext'
import { antdPalette } from './antdPalette'

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>(() => readInitialMode())
  const [marketScheme, setMarketSchemeState] = useState<MarketColorScheme>(() => readInitialMarketScheme())
  const [systemDark, setSystemDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches)
  const effectiveTheme: EffectiveTheme = mode === 'system' ? (systemDark ? 'dark' : 'light') : mode
  const palette = antdPalette(effectiveTheme)

  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: dark)')
    const update = (event: MediaQueryListEvent) => setSystemDark(event.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = effectiveTheme
    document.documentElement.dataset.themePreference = mode
    document.documentElement.dataset.marketPalette = marketScheme
    document.documentElement.style.colorScheme = effectiveTheme
  }, [effectiveTheme, mode, marketScheme])

  const value = useMemo<ThemeContextValue>(() => ({
    mode,
    effectiveTheme,
    setMode(nextMode) {
      localStorage.setItem(THEME_STORAGE_KEY, nextMode)
      setModeState(nextMode)
    },
    marketScheme,
    setMarketScheme(nextScheme) {
      localStorage.setItem(MARKET_SCHEME_STORAGE_KEY, nextScheme)
      setMarketSchemeState(nextScheme)
    },
  }), [effectiveTheme, mode, marketScheme])

  return (
    <ThemeContext.Provider value={value}>
      <ConfigProvider
        locale={zhCN}
        wave={{ disabled: true }}
        theme={{
          algorithm: effectiveTheme === 'dark' ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
          token: {
            borderRadius: 6,
            borderRadiusLG: 10,
            borderRadiusSM: 4,
            controlHeight: 34,
            controlHeightSM: 28,
            controlHeightLG: 42,
            // OKX high-contrast monochrome primary CTA.
            colorPrimary: palette.solid,
            colorPrimaryHover: palette.solidHover,
            colorPrimaryActive: palette.solidHover,
            colorTextLightSolid: palette.accentInk,
            colorLink: palette.accent,
            colorLinkHover: palette.accentHover,
            colorText: palette.ink,
            colorTextSecondary: palette.secondary,
            colorTextTertiary: palette.quiet,
            colorTextQuaternary: palette.quiet,
            colorBorder: palette.border,
            colorBorderSecondary: palette.border,
            colorSplit: palette.border,
            colorBgBase: palette.paper,
            colorBgLayout: palette.paper,
            colorBgContainer: palette.raised,
            colorBgElevated: palette.elevated,
            colorFillAlter: palette.subtle,
            colorFillSecondary: palette.subtle,
            colorSuccess: palette.success,
            colorWarning: palette.warning,
            colorError: palette.error,
            colorInfo: palette.info,
            controlItemBgActive: palette.active,
            controlItemBgActiveHover: palette.hover,
            controlOutline: palette.focusRing,
            controlOutlineWidth: 2,
            fontFamily: 'var(--font-body)',
            fontFamilyCode: 'var(--font-mono)',
            fontSize: 13,
            boxShadow: 'var(--shadow-float)',
            boxShadowSecondary: 'var(--shadow-float)',
            boxShadowTertiary: 'var(--shadow-card)',
            wireframe: false,
          },
          components: {
            Layout: {
              bodyBg: palette.paper,
              headerBg: palette.raised,
              siderBg: palette.raised,
              headerHeight: 56,
              headerPadding: 0,
            },
            Button: {
              primaryShadow: 'none',
              defaultShadow: 'none',
              dangerShadow: 'none',
              fontWeight: 600,
              primaryColor: palette.accentInk,
              defaultBg: palette.muted,
              defaultBorderColor: 'transparent',
              defaultColor: palette.ink,
              defaultHoverBg: palette.hover,
              defaultHoverBorderColor: palette.borderStrong,
              defaultHoverColor: palette.ink,
              paddingInline: 14,
            },
            Alert: { defaultPadding: '10px 14px', withDescriptionPadding: '12px 16px' },
            Tag: { defaultBg: palette.subtle, defaultColor: palette.secondary, borderRadiusSM: 4 },
            Dropdown: { paddingBlock: 4, controlItemBgActive: palette.active, controlItemBgHover: palette.hover },
            Select: {
              optionSelectedBg: palette.active,
              optionSelectedColor: palette.ink,
              optionActiveBg: palette.hover,
              optionHeight: 32,
              selectorBg: palette.subtle,
            },
            Input: {
              activeBg: palette.raised,
              hoverBg: palette.subtle,
              activeShadow: 'none',
              hoverBorderColor: palette.borderStrong,
              activeBorderColor: palette.accent,
            },
            InputNumber: {
              activeBg: palette.raised,
              hoverBg: palette.subtle,
              activeShadow: 'none',
            },
            DatePicker: {
              activeBg: palette.raised,
              hoverBg: palette.subtle,
              activeShadow: 'none',
            },
            Menu: {
              itemHeight: 36,
              itemBorderRadius: 6,
              itemMarginInline: 0,
              itemSelectedBg: palette.active,
              itemSelectedColor: palette.ink,
              itemHoverBg: palette.hover,
              itemColor: palette.secondary,
              groupTitleFontSize: 11,
            },
            Table: {
              headerBg: palette.subtle,
              headerColor: palette.quiet,
              headerSplitColor: 'transparent',
              rowHoverBg: palette.hover,
              rowSelectedBg: palette.active,
              rowSelectedHoverBg: palette.active,
              borderColor: palette.border,
              cellPaddingBlock: 9,
              cellPaddingInline: 12,
              footerBg: palette.subtle,
            },
            Modal: { borderRadiusLG: 12, titleFontSize: 15 },
            Drawer: { colorBgElevated: palette.elevated, footerPaddingBlock: 12, footerPaddingInline: 20 },
            Tabs: {
              itemSelectedColor: palette.ink,
              itemHoverColor: palette.ink,
              itemColor: palette.quiet,
              inkBarColor: palette.accent,
              horizontalItemGutter: 24,
              horizontalItemPadding: '10px 0',
            },
            Tooltip: { colorBgSpotlight: palette.tooltipBg, colorTextLightSolid: palette.tooltipInk },
            Skeleton: { gradientFromColor: palette.subtle, gradientToColor: palette.muted },
            Segmented: {
              itemSelectedBg: effectiveTheme === 'dark' ? palette.hover : palette.raised,
              itemSelectedColor: palette.ink,
              itemColor: palette.quiet,
              trackBg: palette.subtle,
            },
            Switch: {
              colorPrimary: palette.solid,
              colorPrimaryHover: palette.solidHover,
              handleBg: palette.accentInk,
            },
            Checkbox: {
              colorPrimary: palette.solid,
              colorPrimaryHover: palette.solidHover,
              colorWhite: palette.accentInk,
            },
            Descriptions: { labelBg: palette.subtle },
            Pagination: { itemActiveBg: palette.active },
          },
        }}
      >
        {children}
      </ConfigProvider>
    </ThemeContext.Provider>
  )
}

function readInitialMode(): ThemeMode {
  const saved = localStorage.getItem(THEME_STORAGE_KEY)
  return saved === 'light' || saved === 'dark' || saved === 'system' ? saved : 'system'
}

function readInitialMarketScheme(): MarketColorScheme {
  const saved = localStorage.getItem(MARKET_SCHEME_STORAGE_KEY)
  return saved === 'cn' || saved === 'intl' ? saved : 'cn'
}
