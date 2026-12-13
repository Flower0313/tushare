# Tushare Data Platform Design System (OKX Monochrome Terminal)

## Product intent

- Audience: quantitative developers, data engineers, and market platform operators.
- Primary jobs: browse API metadata, configure collection requests, submit background sync jobs, inspect execution history, and analyze market data in interactive dashboards.
- Voice: institutional, precise, high-contrast, and operational.
- Navigation uses a 56px top bar on desktop with a contextual domain sub-bar, and a drawer on compact screens.
- Light, Dark and System share semantic tokens (default: System). Controls, tables, SQL editors, and ECharts visualizations follow the same monochrome architecture.

## Color & surface ramp

Source of truth: `frontend/tokens.css`, mirrored for Ant Design 6 in `frontend/src/components/theme/antdPalette.ts`.

- **Dark mode**: Pure black canvas `#000000`, raised card `#0d0d0f`, filled control surface `#151518`, muted secondary `#1e1e22`, hover `#232328`. Zero blue cast.
- **Light mode**: Neutral canvas `#f6f6f7`, raised card `#ffffff`, filled control surface `#f1f1f4`, muted secondary `#e7e7ec`.
- **Primary CTA (OKX signature inversion)**: `#ffffff` fill with `#000000` ink in dark mode; `#0a0a0a` fill with `#ffffff` ink in light mode. No gradients or glow shadows.
- **Semantic colors**: Reserved strictly for operational status (`success`, `warning`, `danger`, `info`) and financial market direction (`--color-market-rise` / `--color-market-fall`, defaulting to CN red-rise/green-fall with a toggle in Settings for international green-rise/red-fall).
- Every text/surface pairing clears WCAG AA 4.5:1 contrast.

## Typography & density

- Display & KPI numerals: Manrope Variable (`tabular-nums`, tight `-0.03em` tracking).
- UI & prose: Inter Variable.
- Identifiers, API names, SQL, JSON, and numeric columns: Source Code Pro Variable (`tabular-nums`, ligatures off).
- Control height: `34px` (`--control-height: 2.125rem`), compact `28px`, radii `4px / 6px / 10px / 12px`.

## Motion

- Route changes are instant; data refreshes preserve previous content (stale-while-revalidate).
- Command palette opens, closes, and moves selection at 0ms.
- Button press: `100ms`; hover/border highlight: `140ms`; tab/segmented indicator: `180ms`.
- Status dots pulse only while live (`RUNNING`, `SYNC_RUNNING`).
- ECharts first paint `200ms`, updates `160ms`, theme swaps `0ms` preserving `dataZoom`; `prefers-reduced-motion: reduce` disables nonessential CSS and canvas motion.
