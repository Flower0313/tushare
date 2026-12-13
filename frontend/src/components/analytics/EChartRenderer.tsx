import { useEffect, useMemo, useRef, useState } from 'react'
import type { EChartsCoreOption } from 'echarts/core'
import type { ChartData, ChartVisualSpec } from '../../api/analytics'
import type { MarketColorScheme } from '../theme/themeContext'
import { chartOption } from './chartOptionFactory'
import './EChartRenderer.css'

interface Props {
  chart: ChartVisualSpec
  data: ChartData
  className?: string
  resetTrigger?: number
  onHoverRow?: (row: ChartData['rows'][number] | null) => void
}

type Renderer = {
  setOption: (option: object, opts?: object) => void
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

function readMarketScheme(): MarketColorScheme {
  return document.documentElement.dataset.marketPalette === 'intl' ? 'intl' : 'cn'
}

function pointCount(data: ChartData) {
  return data.rows?.length ?? data.points?.length ?? 0
}

export function EChartRenderer({ chart, data, className, resetTrigger = 0, onHoverRow }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const instance = useRef<Renderer | null>(null)
  const latestOption = useRef<EChartsCoreOption>({})
  const hoverCallback = useRef(onHoverRow)
  hoverCallback.current = onHoverRow

  const rendered = useRef<{ dark: boolean; marketScheme: MarketColorScheme; data: ChartData; count: number } | null>(null)
  const [error, setError] = useState(false)
  const [dark, setDark] = useState(document.documentElement.dataset.theme === 'dark')
  const [marketScheme, setMarketScheme] = useState<MarketColorScheme>(readMarketScheme)
  const [reducedMotion, setReducedMotion] = useState(prefersReducedMotion)
  const streaming = useRef({ dark, marketScheme, data })
  streaming.current = { dark, marketScheme, data }

  const option = useMemo(
    () => chartOption(chart, data, dark, { enabled: !reducedMotion, duration: 200 }, marketScheme),
    [chart, data, dark, reducedMotion, marketScheme],
  )
  latestOption.current = option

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
        rendered.current = { ...streaming.current, count: pointCount(streaming.current.data) }
        renderer.on('updateAxisPointer', (param: { dataIndex?: number; data?: unknown }) => {
          const cb = hoverCallback.current
          if (!cb) return
          const axesInfo = (param as unknown as { axesInfo?: Array<{ value?: number }> }).axesInfo
          const idx = axesInfo?.[0]?.value ?? param.dataIndex
          if (typeof idx === 'number' && streaming.current.data.rows[idx]) {
            cb(streaming.current.data.rows[idx])
          }
        })
        renderer.on('globalout', () => hoverCallback.current?.(null))
        resize = new ResizeObserver(() => renderer.resize())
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
    }
  }, [])

  useEffect(() => {
    const renderer = instance.current
    if (!renderer) return
    const last = rendered.current
    const count = pointCount(data)
    const visualOnly =
      last !== null &&
      (last.dark !== dark || last.marketScheme !== marketScheme) &&
      last.data === data
    const shrunk = last !== null && count < last.count
    rendered.current = { dark, marketScheme, data, count }
    if (visualOnly) {
      // Theme or market-palette swap preserves zoom and legend selection with 0ms delay.
      renderer.setOption(
        { ...option, animation: !reducedMotion, animationDuration: 0, animationDurationUpdate: 0 },
        { replaceMerge: ['series'] },
      )
      return
    }
    renderer.setOption(option, { replaceMerge: ['series'] })
    if (shrunk) renderer.setOption({ dataZoom: [{ start: 0, end: 100 }, { start: 0, end: 100 }] })
  }, [option, dark, marketScheme, data, reducedMotion])

  useEffect(() => {
    if (!resetTrigger || !instance.current) return
    instance.current.setOption({ dataZoom: [{ start: 0, end: 100 }, { start: 0, end: 100 }] })
  }, [resetTrigger])

  if (error) return <div role="alert" className="analytics-chart-error">图表渲染失败，请刷新后重试。</div>
  return <div ref={host} className={`analytics-echart ${className ?? ''}`} role="img" aria-label={chart.title} />
}
