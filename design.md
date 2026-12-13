# Tushare Data Platform Design System

## Product intent

- Audience: data engineers, quantitative developers, and platform operators.
- Primary jobs: browse API metadata, configure collection requests, submit background sync jobs, and inspect execution history.
- Voice: technical, restrained, precise, and operational.
- Navigation stays in a midnight-blue rail on desktop and a drawer on compact screens. The top bar carries route context, the Shanghai date, command search and theme preferences.
- The overview pairs a decorative signal mesh with real schedule counts. The mesh has no numeric meaning. Keep it out of the accessibility tree.
- The overview and catalog share direct entry points to daily prices, adjusted prices, daily fundamentals and income statements. All other registered APIs stay searchable.
- Light, Dark and System share semantic tokens. Controls, tables and the analytical workspaces use the same theme.

## Composition

Desktop uses a 212px rail, a 64px header and a fluid workspace. The overview places data access next to service health, followed by failures and calendar coverage. Metric links lead to the relevant queues. Primary actions stay above the fold. The searchable API index opens into a dedicated detail page with an execution dialog.

At widths below 960px, the rail becomes a drawer. Panels stack into a single column, controls expand to the available width, and tables remain horizontally scrollable rather than compressing data into unreadable cells.

## Typography

Source of truth: `--font-display`, `--font-body`, `--font-mono` in `frontend/tokens.css`, loaded from `@fontsource-variable` in `frontend/src/main.tsx`.

- Display and page titles: Manrope Variable, 600.
- Interface and body copy: Inter Variable, 400–600.
- API names, identifiers, counts, and machine values: Source Code Pro Variable, 400–600, with tabular numerals.
- Page title: 28–36px / 1.15 depending on available width.
- Section title: 14–16px / 1.4.
- Body: 13–14px / 1.6.
- Supporting text: 11–13px / 1.5.
- Labels remain sentence case; uppercase is reserved for short status codes only.

## Color

Use the semantic tokens in `frontend/tokens.css` and keep the Ant Design palette in sync. Shell styling and the collection console live in `frontend/src/styles/platform.css`.

- Midnight #0c142c anchors navigation. The light canvas uses #f3f5fb and white. Dark mode pairs #090f20 with #111a30.
- Indigo #354fe2 identifies primary actions. The spectrum graphic stays within the overview banner.
- Green indicates success. Warm red and amber indicate errors and warnings. Status text accompanies every indicator.

## Spacing and shape

- Base spacing unit: 4px.
- Common control spacing: 8px, 12px, 16px, 24px, 32px.
- Controls are 36px tall (`--control-height: 2.25rem`); touch-first primary actions target 44px on compact screens.
- Controls use 8px radius; larger panels use 12–16px radius.
- Surfaces are separated primarily by rules and spacing. Nested cards are avoided.

## Motion

- Motion exists only for feedback, state indication, and spatial continuity.
- Route changes are instant: the shell and route skeleton already hold the final layout, so pages do not replay an entrance animation.
- Button press: 120ms transform (`--duration-press`).
- Hover and selected-state color changes: 160ms (`--duration-state`).
- Command palette opens, closes, and moves its highlight at 0ms; it is used in rapid bursts.
- Chart first paint: 200ms; same-structure data updates: 160ms; theme swaps: 0ms and keep the current zoom.
- Drawers and dialogs use the component library's focus-safe transitions.
- Status dots pulse only while a run is live (`RUNNING`, `SYNC_RUNNING`); settled states stay still.
- `prefers-reduced-motion: reduce` disables nonessential motion, and charts read the media query directly because canvas is outside the CSS cascade.
- Focus feedback is immediate and never animated, but it is never removed.

## Interaction rules

- One primary action per local context.
- Sync actions expose loading and disable repeated submission.
- Sync uses UPSERT. Explain the effective unique keys and alert users when a different adjustment mode will overwrite prices.
- Keyboard focus uses a visible two-layer ring.
- Empty, loading, error, disabled, hover, active, and selected states must remain distinguishable.
- Data tables do not animate rows; operational data should remain spatially stable.

## Exports

### CSS tokens

Canonical implementation: `frontend/tokens.css`.

### Tailwind theme mapping

```css
@theme {
  --color-paper: var(--color-paper);
  --color-ink: var(--color-ink);
  --color-accent: var(--color-accent);
  --font-sans: var(--font-body);
  --font-display: var(--font-display);
  --font-mono: var(--font-mono);
  --radius-control: var(--radius-control);
  --radius-panel: var(--radius-panel);
}
```

### DTCG token shape

```json
{
  "color": {
    "paper": { "$type": "color", "$value": "#f3f5fb" },
    "ink": { "$type": "color", "$value": "#11192f" },
    "accent": { "$type": "color", "$value": "#354fe2" }
  },
  "dimension": {
    "space-4": { "$type": "dimension", "$value": "16px" },
    "control-height": { "$type": "dimension", "$value": "36px" },
    "rail-width": { "$type": "dimension", "$value": "212px" }
  }
}
```

### shadcn-compatible variables

```css
:root {
  --background: var(--color-paper);
  --foreground: var(--color-ink);
  --card: var(--color-paper-raised);
  --card-foreground: var(--color-ink);
  --primary: var(--color-accent);
  --primary-foreground: var(--color-accent-ink);
  --border: var(--color-rule);
  --ring: var(--color-focus);
  --radius: var(--radius-control);
}
```
