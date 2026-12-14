import type { EChartsCoreOption } from 'echarts/core'
import type { ChartData, ChartVisualSpec } from '../../api/analytics'
import type { MarketColorScheme } from '../theme/themeContext'
import { computeMovingAverage, sortCandlestickRows, type CandlestickChartConfig } from './candlestickMeta'
import { chartTheme } from './chartTheme'

type Row = ChartData['rows'][number]
type Config = NonNullable<ChartVisualSpec['config']>

export function treemapNodes(rows: Row[], dimensions: string[], metric = 'metric_0') {
  type Node = { name: string; value: number; children?: Node[] }
  const root: Node[] = []
  for (const row of rows) {
    const value = Number(row[metric] ?? 0)
    if (!Number.isFinite(value) || value <= 0) continue
    let siblings = root
    for (let level = 0; level < dimensions.length; level += 1) {
      const name = String(row[dimensions[level]] ?? '未分类')
      let node = siblings.find((item) => item.name === name)
      if (!node) { node = { name, value: 0 }; siblings.push(node) }
      node.value += value
      if (level < dimensions.length - 1) { node.children ??= []; siblings = node.children }
    }
  }
  const sort = (nodes: Node[]) => {
    nodes.sort((a, b) => a.name.localeCompare(b.name))
    nodes.forEach((node) => node.children && sort(node.children))
  }
  sort(root)
  return root
}

export interface ChartMotion {
  enabled: boolean
  /** First paint duration. Same-structure data updates run slightly faster. */
  duration: number
}

export const DEFAULT_CHART_MOTION: ChartMotion = { enabled: true, duration: 200 }

const numFmt = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 4 })

function formatValue(val: unknown): string {
  if (val === null || val === undefined || val === '') return '—'
  if (typeof val === 'boolean') return val ? '是' : '否'
  if (typeof val === 'number') return Number.isFinite(val) ? numFmt.format(val) : '—'
  return String(val)
}

function escapeHtml(text: unknown): string {
  return String(text ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

const computeMA = computeMovingAverage

function axisTooltipFormatter(theme: ReturnType<typeof chartTheme>, candlestickConfig?: CandlestickChartConfig) {
  return (params: unknown) => {
    const items = (Array.isArray(params) ? params : [params]) as Array<{
      axisValueLabel?: string
      seriesName?: string
      seriesType?: string
      color?: string
      data?: Record<string, unknown> | number[]
      value?: unknown
      dimensionNames?: string[]
      encode?: { y?: Array<number | string>; x?: Array<number | string> }
    }>
    if (!items.length) return ''
    const sampleRow =
      items[0].data && !Array.isArray(items[0].data)
        ? items[0].data
        : items[0].value && typeof items[0].value === 'object' && !Array.isArray(items[0].value)
          ? (items[0].value as Record<string, unknown>)
          : null
    const rawTitle = candlestickConfig?.title_field && sampleRow ? sampleRow[candlestickConfig.title_field] : null
    const titlePrefix =
      rawTitle !== null && rawTitle !== undefined && String(rawTitle).trim() !== ''
        ? `${String(rawTitle)} · `
        : ''
    const header = escapeHtml(`${titlePrefix}${items[0].axisValueLabel ?? ''}`)
    const rowsHtml = items
      .map((item) => {
        const dot = `<span style="display:inline-block;width:6px;height:6px;border-radius:50%;background:${escapeHtml(item.color ?? theme.ink)};margin-right:7px;"></span>`
        if (item.seriesType === 'candlestick' && item.data && !Array.isArray(item.data)) {
          const rec = item.data
          const keys = Object.keys(rec)
          const open = Number((candlestickConfig ? rec[candlestickConfig.open_field] : undefined) ?? rec.open ?? rec[keys[1]] ?? NaN)
          const close = Number((candlestickConfig ? rec[candlestickConfig.close_field] : undefined) ?? rec.close ?? rec[keys[2]] ?? NaN)
          const high = Number((candlestickConfig ? rec[candlestickConfig.high_field] : undefined) ?? rec.high ?? rec[keys[4]] ?? NaN)
          const low = Number((candlestickConfig ? rec[candlestickConfig.low_field] : undefined) ?? rec.low ?? rec[keys[3]] ?? NaN)
          const dirColor = Number.isFinite(open) && Number.isFinite(close)
            ? (close >= open ? theme.rise : theme.fall)
            : theme.ink
          const pct = Number.isFinite(open) && open !== 0 && Number.isFinite(close)
            ? `${close >= open ? '+' : ''}${(((close - open) / open) * 100).toFixed(2)}%`
            : '—'
          const extraRows = (candlestickConfig?.display_fields ?? [])
            .filter((field) => field && field !== candlestickConfig?.title_field)
            .map((field) => [field, formatValue(rec[field]), theme.ink] as const)
          return [
            ['开盘', formatValue(open), theme.ink],
            ['最高', formatValue(high), theme.ink],
            ['最低', formatValue(low), theme.ink],
            ['收盘', formatValue(close), dirColor],
            ['涨跌幅', pct, dirColor],
            ...extraRows,
          ]
            .map(
              ([label, value, color]) =>
                `<div style="display:flex;justify-content:space-between;align-items:center;gap:18px;line-height:1.65;">`
                + `<span style="color:${theme.muted}">${escapeHtml(label)}</span>`
                + `<span style="font-family:var(--font-mono,monospace);font-variant-numeric:tabular-nums;font-weight:600;color:${color}">${escapeHtml(value)}</span>`
                + `</div>`,
            )
            .join('')
        }
        let rawVal: unknown = item.value
        if (rawVal && typeof rawVal === 'object' && !Array.isArray(rawVal)) {
          const obj = rawVal as Record<string, unknown>
          const yDim = item.encode?.y?.[0]
          const yKey =
            typeof yDim === 'number'
              ? item.dimensionNames?.[yDim]
              : typeof yDim === 'string'
                ? yDim
                : undefined
          if (yKey && yKey in obj) {
            rawVal = obj[yKey]
          } else if (candlestickConfig && item.seriesName === '成交量' && candlestickConfig.volume_field) {
            rawVal = obj[candlestickConfig.volume_field]
          } else if (item.seriesName === 'MA5' && '__ma5' in obj) {
            rawVal = obj.__ma5
          } else if (item.seriesName === 'MA10' && '__ma10' in obj) {
            rawVal = obj.__ma10
          } else if (item.seriesName === 'MA20' && '__ma20' in obj) {
            rawVal = obj.__ma20
          } else {
            rawVal = obj.value ?? Object.values(obj).find((v, i) => i > 0 && typeof v === 'number') ?? ''
          }
        } else if (Array.isArray(rawVal)) {
          const yDim = item.encode?.y?.[0]
          rawVal = typeof yDim === 'number' ? rawVal[yDim] : rawVal[rawVal.length - 1]
        }
        return (
          `<div style="display:flex;justify-content:space-between;align-items:center;gap:18px;line-height:1.65;">`
          + `<span style="display:inline-flex;align-items:center;color:${theme.muted}">${dot}${escapeHtml(item.seriesName ?? '')}</span>`
          + `<span style="font-family:var(--font-mono,monospace);font-variant-numeric:tabular-nums;font-weight:600;color:${theme.ink}">${escapeHtml(formatValue(rawVal))}</span>`
          + `</div>`
        )
      })
      .join('')

    return (
      `<div style="min-width:152px;font-size:12px;">`
      + (header ? `<div style="margin-bottom:6px;padding-bottom:5px;border-bottom:1px solid ${theme.grid};font-family:var(--font-mono,monospace);font-size:11px;font-weight:600;color:${theme.ink}">${header}</div>` : '')
      + rowsHtml
      + `</div>`
    )
  }
}

export function chartOption(
  chart: ChartVisualSpec,
  data: ChartData,
  dark = false,
  motion: ChartMotion = DEFAULT_CHART_MOTION,
  marketScheme: MarketColorScheme = 'cn',
  compactViewport = false,
): EChartsCoreOption {
  const config = chart.config as Config | null | undefined
  const theme = chartTheme(dark, marketScheme)
  const { ink, muted, grid, axisLine } = theme
  const monoFont = '"Source Code Pro Variable", "Inter Variable", monospace'

  const showSlider = !compactViewport
  const sliderStyle = {
    type: 'slider' as const,
    bottom: 20,
    height: 13,
    borderColor: 'transparent',
    backgroundColor: theme.zoomTrack,
    fillerColor: theme.zoomFiller,
    handleSize: '78%',
    handleStyle: { color: theme.zoomHandle, borderColor: 'transparent' },
    moveHandleSize: 0,
    brushSelect: false,
    dataBackground: {
      lineStyle: { color: theme.axisLine, width: 1 },
      areaStyle: { color: theme.grid, opacity: 0.4 },
    },
    selectedDataBackground: {
      lineStyle: { color: theme.ink, width: 1 },
      areaStyle: { color: theme.zoomFiller, opacity: 0.45 },
    },
    textStyle: { color: muted, fontFamily: monoFont, fontSize: 10 },
  }

  const common = {
    color: theme.palette,
    backgroundColor: 'transparent',
    textStyle: { color: ink, fontFamily: '"Inter Variable", "Microsoft YaHei UI", sans-serif' },
    tooltip: {
      trigger: 'axis' as const,
      confine: true,
      padding: [10, 12],
      backgroundColor: theme.tooltip,
      borderColor: theme.tooltipBorder,
      borderWidth: 1,
      textStyle: { color: ink, fontSize: 12 },
      axisPointer: {
        type: 'cross' as const,
        lineStyle: { color: theme.pointerLine, width: 1, type: 'dashed' as const },
        crossStyle: { color: theme.pointerLine, width: 1, type: 'dashed' as const },
        label: {
          backgroundColor: theme.pointerLabelBg,
          color: theme.pointerLabelInk,
          fontFamily: monoFont,
          fontSize: 10,
          padding: [3, 6],
        },
      },
      formatter: axisTooltipFormatter(theme, config?.chart_type === 'candlestick' ? config : undefined),
    },
    legend: {
      type: 'scroll' as const,
      itemWidth: 12,
      itemHeight: 8,
      itemGap: 14,
      pageTextStyle: { color: muted },
      pageIconColor: muted,
      show: config?.show_legend ?? true,
      bottom: 0,
      textStyle: { color: muted, fontSize: 11 },
    },
    animation: motion.enabled,
    animationDuration: motion.enabled ? motion.duration : 0,
    animationDurationUpdate: motion.enabled ? 160 : 0,
    animationEasing: 'cubicOut' as const,
    animationEasingUpdate: 'cubicOut' as const,
  }

  const dimensions = config?.dimensions ?? (chart.dimension ? [chart.dimension] : [])
  const measures = config?.metrics?.length ? config.metrics.map((_, index) => `metric_${index}`) : ['metric_0']
  const rows: Row[] = config ? data.rows : data.points.map((point) => ({ label: point.label, metric_0: point.value }))
  const category = config ? dimensions[0] : 'label'
  const zoom = config?.data_zoom ?? true
  const defaultSeriesSpan = compactViewport ? 28 : 50
  const seriesZoomWindow =
    rows.length > defaultSeriesSpan
      ? { startValue: rows.length - defaultSeriesSpan, endValue: rows.length - 1 }
      : { start: 0, end: 100 }
  const dataZoom = zoom
    ? [
        {
          type: 'inside' as const,
          ...seriesZoomWindow,
          minValueSpan: 5,
          zoomOnMouseWheel: true,
          moveOnMouseMove: false,
          moveOnMouseWheel: false,
          preventDefaultMouseMove: true,
          throttle: 16,
        },
        ...(showSlider ? [{ ...sliderStyle, ...seriesZoomWindow }] : []),
      ]
    : []
  const xAxis = {
    type: 'category' as const,
    axisTick: { show: false },
    axisLabel: { color: muted, hideOverlap: true, margin: 10, width: 100, overflow: 'truncate' as const, fontFamily: monoFont, fontSize: 11 },
    axisLine: { lineStyle: { color: axisLine } },
  }
  const yAxis = {
    type: 'value' as const,
    axisLabel: { color: muted, hideOverlap: true, fontFamily: monoFont, fontSize: 11 },
    splitLine: { lineStyle: { color: grid, type: 'dashed' as const } },
  }

  if (chart.chart_type === 'line' || chart.chart_type === 'bar') {
    const horizontal = chart.chart_type === 'bar' && config?.chart_type === 'bar' && config.orientation === 'horizontal'
    return {
      ...common,
      dataset: { source: rows },
      grid: { left: 10, right: horizontal && config?.show_labels ? 64 : 16, top: 18, bottom: zoom && showSlider ? 52 : 28, containLabel: true },
      xAxis: horizontal ? yAxis : xAxis,
      yAxis: horizontal ? xAxis : { ...yAxis, position: 'right' as const },
      dataZoom,
      series: measures.map((name, index) => ({
        name: config?.metrics?.[index]?.field ?? (chart.metric || '记录数'),
        type: chart.chart_type,
        smooth: config?.chart_type === 'line' ? config.smooth : false,
        connectNulls: config?.chart_type === 'line' ? config.connect_nulls : false,
        stack: config?.chart_type === 'bar' && config.stacked ? 'total' : undefined,
        ...(chart.chart_type === 'line'
          ? {
              showSymbol: rows.length <= 24,
              symbol: 'circle',
              symbolSize: 5,
              lineStyle: { width: index === 0 ? 2 : 1.6 },
              ...(index === 0
                ? {
                    areaStyle: {
                      color: {
                        type: 'linear',
                        x: 0,
                        y: 0,
                        x2: 0,
                        y2: 1,
                        colorStops: [
                          { offset: 0, color: theme.areaStart },
                          { offset: 1, color: theme.areaEnd },
                        ],
                      },
                    },
                  }
                : {}),
            }
          : {
              barMaxWidth: 34,
              itemStyle: {
                borderRadius: horizontal ? [0, 3, 3, 0] : [3, 3, 0, 0],
              },
              emphasis: { focus: 'series' as const },
            }),
        labelLayout: { hideOverlap: true },
        label: { show: config?.show_labels ?? false, color: ink, fontFamily: monoFont, fontSize: 11, position: horizontal ? 'right' : 'top' },
        encode: horizontal ? { y: category, x: name } : { x: category, y: name },
      })),
    }
  }

  if (chart.chart_type === 'pie') {
    const ranked = rows
      .map((row) => ({ label: String(row[category] ?? '未分类'), value: Number(row[measures[0]] ?? 0) }))
      .filter((item) => item.value > 0)
      .sort((a, b) => b.value - a.value)
    const top = ranked.slice(0, config?.top_n ?? 8)
    const rest = ranked.slice(top.length).reduce((sum, item) => sum + item.value, 0)
    if (rest > 0 && (!config || config.chart_type !== 'pie' || config.merge_others)) top.push({ label: '其他', value: rest })
    return {
      ...common,
      tooltip: {
        ...common.tooltip,
        trigger: 'item' as const,
        axisPointer: undefined,
        formatter: '{b}: {c} ({d}%)',
      },
      dataset: { source: top },
      series: [
        {
          type: 'pie',
          radius: config?.chart_type === 'pie' && config.donut ? ['48%', '74%'] : ['0%', '72%'],
          center: ['50%', '46%'],
          itemStyle: { borderColor: theme.surface, borderWidth: 2 },
          encode: { itemName: 'label', value: 'value' },
          label: { show: config?.show_labels ?? false, color: ink, fontSize: 11 },
        },
      ],
    }
  }

  if (chart.chart_type === 'scatter' && config?.chart_type === 'scatter') {
    const sizeIndex = data.columns.indexOf(config.size_field ?? '')
    return {
      ...common,
      tooltip: { ...common.tooltip, trigger: 'item' as const, formatter: undefined },
      dataset: { source: rows },
      grid: { left: 54, right: 24, top: 28, bottom: 70 },
      xAxis: { ...yAxis, name: config.x_field, nameTextStyle: { color: muted, fontSize: 11 } },
      yAxis: { ...yAxis, name: config.y_field, nameTextStyle: { color: muted, fontSize: 11 } },
      dataZoom,
      visualMap: config.size_field
        ? { show: true, dimension: config.size_field, min: 0, right: 0, bottom: 84, textStyle: { color: muted, fontSize: 11 } }
        : undefined,
      series: [
        {
          type: 'scatter',
          symbolSize:
            config.size_field && sizeIndex >= 0
              ? (value: number[]) => Math.max(7, Math.min(42, Math.sqrt(Math.max(0, Number(value[sizeIndex] ?? 0))) * 3))
              : 10,
          itemStyle: { opacity: 0.82 },
          encode: {
            x: config.x_field,
            y: config.y_field,
            tooltip: [config.x_field, config.y_field, ...(config.category_field ? [config.category_field] : [])],
          },
        },
      ],
    }
  }

  if (chart.chart_type === 'candlestick' && config?.chart_type === 'candlestick') {
    const ordered = sortCandlestickRows(rows, config.time_field)
    const closes = ordered.map((row) => Number(row[config.close_field] ?? 0))
    const latestClose = closes.length ? closes[closes.length - 1] : null
    const latestOpen = ordered.length ? Number(ordered[ordered.length - 1][config.open_field] ?? 0) : null
    const latestColor = latestClose !== null && latestOpen !== null
      ? (latestClose >= latestOpen ? theme.rise : theme.fall)
      : theme.ink

    const hasVolume = Boolean(config.volume_field)
    const defaultCandleSpan = compactViewport ? 36 : 66
    const candleWindow =
      ordered.length > defaultCandleSpan
        ? { startValue: ordered.length - defaultCandleSpan, endValue: ordered.length - 1 }
        : { start: 0, end: 100 }
    const candleZoom = zoom
      ? [
          {
            type: 'inside' as const,
            xAxisIndex: hasVolume ? [0, 1] : [0],
            ...candleWindow,
            minValueSpan: 12,
            zoomOnMouseWheel: true,
            moveOnMouseMove: false,
            moveOnMouseWheel: false,
            preventDefaultMouseMove: true,
            throttle: 16,
          },
          ...(showSlider ? [{ ...sliderStyle, xAxisIndex: hasVolume ? [0, 1] : [0], ...candleWindow }] : []),
        ]
      : []

    const ma5 = computeMA(closes, 5)
    const ma10 = computeMA(closes, 10)
    const ma20 = computeMA(closes, 20)
    const enriched = ordered.map((row, index) => ({
      ...row,
      __ma5: ma5[index],
      __ma10: ma10[index],
      __ma20: ma20[index],
    }))

    const volumeSeries = config.volume_field
      ? [
          {
            type: 'bar' as const,
            name: '成交量',
            barMaxWidth: 20,
            xAxisIndex: 1,
            yAxisIndex: 1,
            encode: { x: config.time_field, y: config.volume_field },
            itemStyle: {
              borderRadius: [2, 2, 0, 0],
              color: (param: { data?: Row }) => {
                const rec = param.data
                if (!rec) return theme.riseSoft
                const o = Number(rec[config.open_field] ?? 0)
                const c = Number(rec[config.close_field] ?? 0)
                return c >= o ? theme.riseSoft : theme.fallSoft
              },
            },
          },
        ]
      : []

    const maSeries =
      ordered.length >= 5
        ? [
            { key: '__ma5', name: 'MA5', color: theme.maColors[0] },
            { key: '__ma10', name: 'MA10', color: theme.maColors[1] },
            { key: '__ma20', name: 'MA20', color: theme.maColors[2] },
          ].map((ma) => ({
            type: 'line' as const,
            name: ma.name,
            showSymbol: false,
            smooth: true,
            lineStyle: { width: 1.2, color: ma.color, opacity: 0.88 },
            itemStyle: { color: ma.color },
            encode: { x: config.time_field, y: ma.key },
          }))
        : []

    return {
      ...common,
      legend: {
        ...common.legend,
        data: [
          { name: '价格', itemStyle: { color: theme.rise } },
          ...(hasVolume ? [{ name: '成交量', itemStyle: { color: theme.muted } }] : []),
          ...(ordered.length >= 5
            ? [
                { name: 'MA5', itemStyle: { color: theme.maColors[0] } },
                { name: 'MA10', itemStyle: { color: theme.maColors[1] } },
                { name: 'MA20', itemStyle: { color: theme.maColors[2] } },
              ]
            : []),
        ],
      },
      axisPointer: { link: [{ xAxisIndex: 'all' }] },
      dataset: { source: enriched },
      grid: hasVolume
        ? [
            { left: compactViewport ? 6 : 12, right: compactViewport ? 50 : 64, top: 14, height: showSlider ? '57%' : '62%' },
            { left: compactViewport ? 6 : 12, right: compactViewport ? 50 : 64, top: showSlider ? '76%' : '79%', bottom: zoom && showSlider ? 48 : 24 },
          ]
        : { left: compactViewport ? 6 : 12, right: compactViewport ? 50 : 64, top: 14, bottom: zoom && showSlider ? 52 : 26 },
      xAxis: hasVolume
        ? [{ ...xAxis }, { ...xAxis, gridIndex: 1, axisLabel: { show: false } }]
        : xAxis,
      yAxis: hasVolume
        ? [
            { ...yAxis, scale: true, position: 'right' as const },
            { ...yAxis, gridIndex: 1, position: 'right' as const, splitNumber: 2, axisLabel: { ...yAxis.axisLabel, showMaxLabel: false } },
          ]
        : { ...yAxis, scale: true, position: 'right' as const },
      dataZoom: candleZoom,
      series: [
        {
          type: 'candlestick' as const,
          name: '价格',
          barMaxWidth: 20,
          encode: { x: config.time_field, y: [config.open_field, config.close_field, config.low_field, config.high_field] },
          itemStyle: {
            color: theme.rise,
            color0: theme.fall,
            borderColor: theme.rise,
            borderColor0: theme.fall,
            borderWidth: 1,
          },
          markLine:
            latestClose !== null
              ? {
                  symbol: ['none', 'none'],
                  silent: true,
                  animation: false,
                  z: 10,
                  lineStyle: { type: 'dashed' as const, color: latestColor, width: 1, opacity: 0.72 },
                  label: {
                    show: true,
                    position: 'end' as const,
                    formatter: () => formatValue(latestClose),
                    backgroundColor: latestColor,
                    color: '#ffffff',
                    fontFamily: monoFont,
                    fontSize: 10,
                    fontWeight: 600,
                    padding: [2, 6],
                    borderRadius: 3,
                  },
                  data: [{ yAxis: latestClose }],
                }
              : undefined,
        },
        ...volumeSeries,
        ...maSeries,
      ],
    }
  }

  if (chart.chart_type === 'treemap') {
    return {
      ...common,
      tooltip: { ...common.tooltip, trigger: 'item' as const, axisPointer: undefined, formatter: undefined },
      series: [
        {
          type: 'treemap',
          data: treemapNodes(rows, dimensions),
          roam: false,
          breadcrumb: {
            show: true,
            itemStyle: { color: theme.zoomTrack, borderColor: theme.axisLine, textStyle: { color: ink } },
          },
          itemStyle: { borderColor: theme.surface, borderWidth: 1, gapWidth: 1 },
          leafDepth: 1,
          label: { show: true, fontSize: 11 },
        },
      ],
    }
  }

  if (chart.chart_type === 'funnel') {
    const source = rows.map((row) => ({ stage: String(row[category] ?? '未分类'), value: Number(row[measures[0]] ?? 0) }))
    return {
      ...common,
      tooltip: {
        ...common.tooltip,
        trigger: 'item' as const,
        axisPointer: undefined,
        formatter: '{b}: {c} ({d}%)',
      },
      dataset: { source },
      series: [
        {
          type: 'funnel',
          sort: config?.sort_desc ? 'descending' : 'ascending',
          itemStyle: { borderColor: theme.surface, borderWidth: 1 },
          encode: { itemName: 'stage', value: 'value' },
          label: { show: true, color: ink, fontSize: 11, formatter: '{b}: {c} ({d}%)' },
        },
      ],
    }
  }

  return { ...common, series: [] }
}
