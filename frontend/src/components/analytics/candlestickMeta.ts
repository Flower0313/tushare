import type { ChartData, ChartVisualSpec } from '../../api/analytics'

type Row = ChartData['rows'][number]
export type CandlestickChartConfig = Extract<NonNullable<ChartVisualSpec['config']>, { chart_type: 'candlestick' }>

export interface CandlestickExtraItem {
  field: string
  value: string | number | boolean | null
}

export interface CandlestickReadout {
  title: string | null
  distinctTitleCount: number
  time: string
  open: number
  high: number
  low: number
  close: number
  vol: number | null
  pct: number | null
  isRise: boolean
  ma5: number | null
  ma10: number | null
  ma20: number | null
  extras: CandlestickExtraItem[]
}

export interface CandlestickRangePreset {
  key: string
  label: string
  bars: number | null
}

export const CANDLESTICK_RANGE_PRESETS: readonly CandlestickRangePreset[] = [
  { key: '1M', label: '1M', bars: 22 },
  { key: '3M', label: '3M', bars: 66 },
  { key: '6M', label: '6M', bars: 130 },
  { key: '1Y', label: '1Y', bars: 250 },
  { key: 'ALL', label: '全部', bars: null },
] as const

export const CANDLESTICK_HISTORY_BATCH = 200

export function sortCandlestickRows(rows: Row[], timeField: string): Row[] {
  return [...rows].sort((a, b) => String(a[timeField] ?? '').localeCompare(String(b[timeField] ?? '')))
}

export function computeMovingAverage(values: number[], period: number): Array<number | null> {
  let rolling = 0
  return values.map((val, index) => {
    rolling += val
    if (index >= period) rolling -= values[index - period]
    if (index < period - 1) return null
    return Number((rolling / period).toFixed(4))
  })
}

export function mergeCandlestickHistory(
  existingRows: Row[],
  olderRows: Row[],
  timeField: string,
): { rows: Row[]; addedCount: number; oldestTime: string | null } {
  const byTime = new Map<string, Row>()
  for (const row of olderRows) {
    const key = String(row[timeField] ?? '')
    if (key) byTime.set(key, row)
  }
  const existingKeys = new Set<string>()
  for (const row of existingRows) {
    const key = String(row[timeField] ?? '')
    if (key) {
      existingKeys.add(key)
      byTime.set(key, row)
    }
  }
  const merged = sortCandlestickRows(Array.from(byTime.values()), timeField)
  const addedCount = Math.max(0, merged.length - existingKeys.size)
  const oldestTime = merged.length ? String(merged[0][timeField] ?? '') || null : null
  return { rows: merged, addedCount, oldestTime }
}

export function formatReadoutValue(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'boolean') return value ? '是' : '否'
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return '—'
    return new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 4 }).format(value)
  }
  return String(value)
}

export function extractCandlestickReadout(
  config: CandlestickChartConfig,
  rows: Row[],
  hoveredRow: Row | null = null,
): CandlestickReadout | null {
  if (!rows.length) return null
  const ordered = sortCandlestickRows(rows, config.time_field)
  const closes = ordered.map((item) => Number(item[config.close_field] ?? 0))
  const ma5Series = computeMovingAverage(closes, 5)
  const ma10Series = computeMovingAverage(closes, 10)
  const ma20Series = computeMovingAverage(closes, 20)

  let activeIndex = ordered.length - 1
  if (hoveredRow) {
    const targetTime = String(hoveredRow[config.time_field] ?? '')
    const matched = ordered.findIndex((item) => String(item[config.time_field] ?? '') === targetTime)
    if (matched >= 0) activeIndex = matched
  }
  const row = hoveredRow ?? ordered[activeIndex]
  if (!row) return null

  const open = Number(row[config.open_field] ?? NaN)
  const high = Number(row[config.high_field] ?? NaN)
  const low = Number(row[config.low_field] ?? NaN)
  const close = Number(row[config.close_field] ?? NaN)
  const vol = config.volume_field ? Number(row[config.volume_field] ?? NaN) : null
  const pct = Number.isFinite(open) && open !== 0 && Number.isFinite(close) ? ((close - open) / open) * 100 : null

  const titleField = config.title_field ?? null
  const rawTitle = titleField ? row[titleField] : null
  const title = rawTitle !== null && rawTitle !== undefined && String(rawTitle).trim() !== '' ? String(rawTitle) : null
  const distinctTitleCount = titleField
    ? new Set(
        ordered
          .map((item) => item[titleField])
          .filter((val) => val !== null && val !== undefined && String(val).trim() !== '')
          .map(String),
      ).size
    : 0

  const extras: CandlestickExtraItem[] = (config.display_fields ?? [])
    .filter((field) => field && field !== titleField)
    .map((field) => ({
      field,
      value: (row[field] ?? null) as string | number | boolean | null,
    }))

  const hoverMa5 = typeof row.__ma5 === 'number' ? row.__ma5 : ma5Series[activeIndex] ?? null
  const hoverMa10 = typeof row.__ma10 === 'number' ? row.__ma10 : ma10Series[activeIndex] ?? null
  const hoverMa20 = typeof row.__ma20 === 'number' ? row.__ma20 : ma20Series[activeIndex] ?? null

  return {
    title,
    distinctTitleCount,
    time: String(row[config.time_field] ?? ''),
    open,
    high,
    low,
    close,
    vol,
    pct,
    isRise: Number.isFinite(open) && Number.isFinite(close) ? close >= open : true,
    ma5: hoverMa5,
    ma10: hoverMa10,
    ma20: hoverMa20,
    extras,
  }
}

export function formatCandlestickSubtitle(readout: CandlestickReadout | null, isHovered = false): string {
  if (!readout?.title) return 'K 线图'
  if (!isHovered && readout.distinctTitleCount > 1) {
    return `${readout.title} · 共 ${readout.distinctTitleCount} 项`
  }
  return readout.title
}
