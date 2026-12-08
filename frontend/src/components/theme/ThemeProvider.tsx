import { ConfigProvider, theme as antdTheme } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { ThemeContext, THEME_STORAGE_KEY, type EffectiveTheme, type ThemeContextValue, type ThemeMode } from './themeContext'
import { antdPalette } from './antdPalette'

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>(() => readInitialMode())
  const [systemDark, setSystemDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches)
  const effectiveTheme: EffectiveTheme = mode === 'system' ? systemDark ? 'dark' : 'light' : mode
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
    document.documentElement.style.colorScheme = effectiveTheme
  }, [effectiveTheme, mode])

  const value = useMemo<ThemeContextValue>(() => ({
    mode,
    effectiveTheme,
    setMode(nextMode) {
      localStorage.setItem(THEME_STORAGE_KEY, nextMode)
      setModeState(nextMode)
    },
  }), [effectiveTheme, mode])

  return <ThemeContext.Provider value={value}>
    <ConfigProvider
      locale={zhCN}
      theme={{
        algorithm: effectiveTheme === 'dark' ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
        token: {
          borderRadius: 8,
          borderRadiusLG: 12,
          borderRadiusSM: 6,
          controlHeight: 36,
          controlHeightSM: 28,
          controlHeightLG: 44,
          // Filled controls use the calmer emerald; text/links use the brighter accent.
          colorPrimary: palette.solid,
          colorPrimaryHover: palette.solidHover,
          colorPrimaryActive: palette.solidHover,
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
          colorSuccess: effectiveTheme === 'dark' ? palette.accent : palette.solid,
          colorWarning: palette.warning,
          colorError: palette.error,
          colorInfo: palette.info,
          controlItemBgActive: palette.active,
          controlItemBgActiveHover: palette.active,
          controlOutline: 'rgba(74, 152, 97, 0.25)',
          controlOutlineWidth: 2,
          fontFamily: 'var(--font-body)',
          fontFamilyCode: 'var(--font-mono)',
          fontSize: 14,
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
            headerHeight: 52,
            headerPadding: 0,
          },
          Button: {
            primaryShadow: 'none',
            defaultShadow: 'none',
            dangerShadow: 'none',
            fontWeight: 550,
            primaryColor: palette.accentInk,
            defaultBg: palette.raised,
            defaultBorderColor: palette.borderStrong,
            defaultColor: palette.ink,
            paddingInline: 14,
          },
          Alert: { defaultPadding: '10px 14px', withDescriptionPadding: '14px 16px' },
          Tag: { defaultBg: palette.subtle, defaultColor: palette.secondary, borderRadiusSM: 6 },
          Dropdown: { paddingBlock: 4, controlItemBgActive: palette.active, controlItemBgHover: palette.hover },
          Select: { optionSelectedBg: palette.active, optionSelectedColor: palette.ink, optionHeight: 32 },
          Menu: {
            itemHeight: 34,
            itemBorderRadius: 8,
            itemMarginInline: 0,
            itemSelectedBg: palette.active,
            itemSelectedColor: palette.ink,
            itemHoverBg: palette.hover,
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
            cellPaddingBlock: 10,
            cellPaddingInline: 12,
            footerBg: palette.subtle,
          },
          Modal: { borderRadiusLG: 12, titleFontSize: 16 },
          Drawer: { colorBgElevated: palette.elevated, footerPaddingBlock: 12, footerPaddingInline: 20 },
          Tabs: { itemSelectedColor: palette.ink, inkBarColor: palette.solid, horizontalItemGutter: 24, horizontalItemPadding: '10px 0' },
          Tooltip: { colorBgSpotlight: effectiveTheme === 'dark' ? '#262f28' : '#151a16', colorTextLightSolid: '#f2f5f3' },
          Skeleton: { gradientFromColor: palette.subtle, gradientToColor: palette.muted },
          Segmented: { itemSelectedBg: palette.raised, trackBg: palette.subtle },
          Descriptions: { labelBg: palette.subtle },
          Pagination: { itemActiveBg: palette.active },
          Input: { activeShadow: '0 0 0 2px rgba(74, 152, 97, 0.25)', hoverBorderColor: palette.borderStrong },
        },
      }}
    >{children}</ConfigProvider>
  </ThemeContext.Provider>
}

function readInitialMode(): ThemeMode {
  const saved = localStorage.getItem(THEME_STORAGE_KEY)
  return saved === 'light' || saved === 'dark' || saved === 'system' ? saved : 'system'
}
