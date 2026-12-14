import { useEffect, useMemo, useRef, useState } from 'react'
import type { EChartsCoreOption } from 'echarts/core'
import type { ChartData, ChartVisualSpec } from '../../api/analytics'
import type { MarketColorScheme } from '../theme/themeContext'
import { chartOption } from './chartOptionFactory'
import './EChartRenderer.css'

export interface VisibleSpanRequest {
  bars: number | null
  nonce: number
}

interface Props {
  chart: ChartVisualSpec
  data: ChartData
  className?: string
  resetTrigger?: number
  onHoverRow?: (row: ChartData['rows'][number] | null) => void
  hasMoreHistory?: boolean
  loadingMoreHistory?: boolean
  onLoadMoreHistory?: (oldestTime: string) => void
  visibleSpanRequest?: VisibleSpanRequest | null
}

type ZoomOptionItem = {
  start?: number
  end?: number
  startValue?: number
  endValue?: number
  [key: string]: unknown
}

type Renderer = {
  setOption: (option: object, opts?: object) => void
  getOption: () => { dataZoom?: ZoomOptionItem[] }
  dispatchAction: (payload: object) => void
  resize: () => void
  dispose: () => void
  on: (event: string, handler: (param: { dataIndex?: number; data?: unknown }) => void) => void
  off: (event: string) => void
}

function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

function isCoarsePointer() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches
  )
}

function readMarketScheme(): MarketColorScheme {
  return document.documentElement.dataset.marketPalette === 'intl' ? 'intl' : 'cn'
}

function extractSourceRows(option: EChartsCoreOption): Array<ChartData['rows'][number]> {
  const dataset = (option as { dataset?: { source?: Array<ChartData['rows'][number]> } }).dataset
  return Array.isArray(dataset?.source) ? dataset.source : []
}

function patchZoomRange(option: EChartsCoreOption, startValue: number, endValue: number): EChartsCoreOption {
  const zoom = (option as { dataZoom?: ZoomOptionItem[] }).dataZoom
  if (!Array.isArray(zoom) || !zoom.length) return option
  return {
    ...option,
    dataZoom: zoom.map((item) => {
      const next = { ...item, startValue, endValue }
      delete next.start
      delete next.end
      return next
    }),
  }
}

function readViewportIndices(
  renderer: Renderer,
  total: number,
): { startIdx: number; endIdx: number } | null {
  if (total <= 0) return null
  const dz = renderer.getOption().dataZoom?.[0]
  if (!dz) return null
  if (typeof dz.startValue === 'number' && typeof dz.endValue === 'number') {
    return {
      startIdx: Math.max(0, Math.round(dz.startValue)),
      endIdx: Math.min(total - 1, Math.round(dz.endValue)),
    }
  }
  if (typeof dz.start === 'number' && typeof dz.end === 'number') {
    return {
      startIdx: Math.max(0, Math.round((dz.start / 100) * (total - 1))),
      endIdx: Math.min(total - 1, Math.round((dz.end / 100) * (total - 1))),
    }
  }
  return null
}

function readInitialWindow(option: EChartsCoreOption, total: number): { startIdx: number; endIdx: number } {
  const dz = (option as { dataZoom?: ZoomOptionItem[] }).dataZoom?.[0]
  if (dz && typeof dz.startValue === 'number' && typeof dz.endValue === 'number') {
    return { startIdx: dz.startValue, endIdx: dz.endValue }
  }
  return { startIdx: 0, endIdx: Math.max(0, total - 1) }
}

export function EChartRenderer({
  chart,
  data,
  className,
  resetTrigger = 0,
  onHoverRow,
  hasMoreHistory = false,
  loadingMoreHistory = false,
  onLoadMoreHistory,
  visibleSpanRequest = null,
}: Props) {
  const host = useRef<HTMLDivElement>(null)
  const instance = useRef<Renderer | null>(null)
  const latestOption = useRef<EChartsCoreOption>({})
  const hoverCallback = useRef(onHoverRow)
  hoverCallback.current = onHoverRow

  const historyControl = useRef({
    hasMore: hasMoreHistory,
    loading: loadingMoreHistory,
    onLoadMore: onLoadMoreHistory,
    timeField: chart.config?.chart_type === 'candlestick' ? chart.config.time_field : null,
  })
  historyControl.current = {
    hasMore: hasMoreHistory,
    loading: loadingMoreHistory,
    onLoadMore: onLoadMoreHistory,
    timeField: chart.config?.chart_type === 'candlestick' ? chart.config.time_field : null,
  }

  const lastRequestedOldest = useRef<string | null>(null)
  const viewport = useRef<{ startIdx: number; endIdx: number } | null>(null)
  const rendered = useRef<{
    dark: boolean
    marketScheme: MarketColorScheme
    compactViewport: boolean
    data: ChartData
    count: number
    oldestKey: string
    newestKey: string
  } | null>(null)

  const [error, setError] = useState(false)
  const [dark, setDark] = useState(document.documentElement.dataset.theme === 'dark')
  const [marketScheme, setMarketScheme] = useState<MarketColorScheme>(readMarketScheme)
  const [reducedMotion, setReducedMotion] = useState(prefersReducedMotion)
  const [compactViewport, setCompactViewport] = useState(
    () => (typeof window !== 'undefined' ? window.innerWidth <= 700 || isCoarsePointer() : false),
  )

  const option = useMemo(
    () => chartOption(chart, data, dark, { enabled: !reducedMotion, duration: 200 }, marketScheme, compactViewport),
    [chart, data, dark, reducedMotion, marketScheme, compactViewport],
  )
  latestOption.current = option

  const timeField = chart.config?.chart_type === 'candlestick' ? chart.config.time_field : null
  const sourceRows = extractSourceRows(option)
  const count = sourceRows.length || data.points?.length || 0
  const oldestKey = timeField && sourceRows.length ? String(sourceRows[0][timeField] ?? '') : ''
  const newestKey = timeField && sourceRows.length ? String(sourceRows[sourceRows.length - 1][timeField] ?? '') : ''

  const streaming = useRef({ dark, marketScheme, compactViewport, data, count, oldestKey, newestKey })
  streaming.current = { dark, marketScheme, compactViewport, data, count, oldestKey, newestKey }

  useEffect(() => {
    const observer = new MutationObserver(() => {
      setDark(document.documentElement.dataset.theme === 'dark')
      setMarketScheme(readMarketScheme())
    })
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'data-market-palette'],
    })
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReducedMotion(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    let cancelled = false
    const target = host.current
    let resize: ResizeObserver | null = null
    void import('./echartsRuntime')
      .then(({ echarts }) => {
        if (cancelled || !target) return
        const renderer = echarts.init(target) as unknown as Renderer
        instance.current = renderer
        renderer.setOption(latestOption.current, { replaceMerge: ['series'] })
        const initialRows = extractSourceRows(latestOption.current)
        viewport.current = readInitialWindow(latestOption.current, initialRows.length)
        rendered.current = { ...streaming.current }

        renderer.on('updateAxisPointer', (param: { dataIndex?: number; data?: unknown }) => {
          const cb = hoverCallback.current
          if (!cb) return
          const axesInfo = (param as unknown as { axesInfo?: Array<{ value?: number }> }).axesInfo
          const idx = axesInfo?.[0]?.value ?? param.dataIndex
          if (typeof idx !== 'number') return
          const rows = extractSourceRows(latestOption.current)
          const row = rows.length ? rows[idx] : streaming.current.data.rows[idx]
          if (row) cb(row)
        })

        renderer.on('datazoom', () => {
          const rows = extractSourceRows(latestOption.current)
          const next = readViewportIndices(renderer, rows.length)
          if (!next) return
          viewport.current = next
          const hc = historyControl.current
          if (!hc.timeField || !hc.hasMore || hc.loading || !hc.onLoadMore || !rows.length) return
          if (next.startIdx <= 18) {
            const oldest = String(rows[0][hc.timeField] ?? '')
            if (oldest && lastRequestedOldest.current !== oldest) {
              lastRequestedOldest.current = oldest
              hc.onLoadMore(oldest)
            }
          }
        })

        renderer.on('globalout', () => hoverCallback.current?.(null))

        resize = new ResizeObserver((entries) => {
          const width = entries[0]?.contentRect.width ?? target.clientWidth
          setCompactViewport(width <= 540 || isCoarsePointer())
          renderer.resize()
        })
        resize.observe(target)
      })
      .catch(() => {
        if (!cancelled) setError(true)
      })
    return () => {
      cancelled = true
      resize?.disconnect()
      instance.current?.dispose()
      instance.current = null
      rendered.current = null
      viewport.current = null
    }
  }, [])

  useEffect(() => {
    const renderer = instance.current
    if (!renderer) return
    const last = rendered.current
    const visualOnly =
      last !== null &&
      (last.dark !== dark || last.marketScheme !== marketScheme || last.compactViewport !== compactViewport) &&
      last.data === data
    const historyPrepended =
      Boolean(timeField) &&
      last !== null &&
      count > last.count &&
      Boolean(oldestKey) &&
      oldestKey !== last.oldestKey &&
      newestKey === last.newestKey

    if (historyPrepended && last) {
      const added = count - last.count
      const currentWin = readViewportIndices(renderer, last.count) ?? viewport.current ?? { startIdx: 0, endIdx: last.count - 1 }
      const anchoredStart = Math.min(count - 1, currentWin.startIdx + added)
      const anchoredEnd = Math.min(count - 1, currentWin.endIdx + added)
      viewport.current = { startIdx: anchoredStart, endIdx: anchoredEnd }
      rendered.current = { dark, marketScheme, compactViewport, data, count, oldestKey, newestKey }
      const anchoredOption = patchZoomRange(
        { ...option, animation: false, animationDuration: 0, animationDurationUpdate: 0 },
        anchoredStart,
        anchoredEnd,
      )
      renderer.setOption(anchoredOption, { replaceMerge: ['series'] })
      return
    }

    const currentWin = last ? readViewportIndices(renderer, last.count) : null
    rendered.current = { dark, marketScheme, compactViewport, data, count, oldestKey, newestKey }

    if (visualOnly) {
      const preserved =
        currentWin && count > 0
          ? patchZoomRange(
              { ...option, animation: !reducedMotion, animationDuration: 0, animationDurationUpdate: 0 },
              Math.min(currentWin.startIdx, count - 1),
              Math.min(currentWin.endIdx, count - 1),
            )
          : { ...option, animation: !reducedMotion, animationDuration: 0, animationDurationUpdate: 0 }
      renderer.setOption(preserved, { replaceMerge: ['series'] })
      return
    }

    lastRequestedOldest.current = null
    viewport.current = readInitialWindow(option, count)
    renderer.setOption(option, { replaceMerge: ['series'] })
  }, [option, dark, marketScheme, compactViewport, data, count, oldestKey, newestKey, timeField, reducedMotion])

  useEffect(() => {
    if (!resetTrigger || !instance.current) return
    const win = readInitialWindow(latestOption.current, count)
    viewport.current = win
    instance.current.setOption(patchZoomRange(latestOption.current, win.startIdx, win.endIdx))
  }, [resetTrigger, count])

  useEffect(() => {
    if (!visibleSpanRequest || !instance.current || count <= 0) return
    const targetStart = visibleSpanRequest.bars === null ? 0 : Math.max(0, count - visibleSpanRequest.bars)
    const targetEnd = count - 1
    viewport.current = { startIdx: targetStart, endIdx: targetEnd }
    instance.current.dispatchAction({
      type: 'dataZoom',
      dataZoomIndex: 0,
      startValue: targetStart,
      endValue: targetEnd,
    })
    const hc = historyControl.current
    if (
      hc.timeField &&
      hc.hasMore &&
      !hc.loading &&
      hc.onLoadMore &&
      oldestKey &&
      (visibleSpanRequest.bars === null || visibleSpanRequest.bars > count)
    ) {
      lastRequestedOldest.current = oldestKey
      hc.onLoadMore(oldestKey)
    }
  }, [visibleSpanRequest, count, oldestKey])

  const isZoomable = ['candlestick', 'line', 'bar'].includes(chart.chart_type)

  if (error) return <div role="alert" className="analytics-chart-error">图表渲染失败，请刷新后重试。</div>
  return (
    <div className={`analytics-echart-wrap ${className ?? ''}`}>
      <div
        ref={host}
        className={`analytics-echart${isZoomable ? ' analytics-echart--interactive' : ''}`}
        role="img"
        aria-label={chart.title}
      />
      {loadingMoreHistory && (
        <div className="analytics-echart__history-pill" role="status" aria-live="polite">
          <span className="analytics-echart__history-dot" aria-hidden="true" />
          加载更早历史…
        </div>
      )}
    </div>
  )
}
