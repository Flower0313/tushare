import { useEffect, useMemo, useRef, useState } from 'react'
import type { EChartsCoreOption } from 'echarts/core'
import type { ChartData, ChartVisualSpec } from '../../api/analytics'
import { chartOption } from './chartOptionFactory'
import './EChartRenderer.css'

interface Props { chart: ChartVisualSpec; data: ChartData; className?: string }

type Renderer = {
  setOption: (option: object, opts?: object) => void
  resize: () => void
  dispose: () => void
}

function prefersReducedMotion() {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function pointCount(data: ChartData) {
  return data.rows?.length ?? data.points?.length ?? 0
}

export function EChartRenderer({ chart, data, className }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const instance = useRef<Renderer | null>(null)
  const latestOption = useRef<EChartsCoreOption>({})
  // What the live instance is currently showing, so option effects can tell a theme
  // swap from a data refresh without guessing.
  const rendered = useRef<{ dark: boolean; data: ChartData; count: number } | null>(null)
  const streaming = useRef({ dark: false, data })
  const [error, setError] = useState(false)
  const [dark, setDark] = useState(document.documentElement.dataset.theme === 'dark')
  const [reducedMotion, setReducedMotion] = useState(prefersReducedMotion)
  streaming.current = { dark, data }
  const option = useMemo(
    () => chartOption(chart, data, dark, { enabled: !reducedMotion, duration: 200 }),
    [chart, data, dark, reducedMotion],
  )
  latestOption.current = option

  useEffect(() => {
    const observer = new MutationObserver(() => setDark(document.documentElement.dataset.theme === 'dark'))
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => observer.disconnect()
  }, [])

  // Charts are canvas, so the CSS reduced-motion block cannot reach them.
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
    void import('./echartsRuntime').then(({ echarts }) => {
      if (cancelled || !target) return
      const renderer = echarts.init(target)
      instance.current = renderer
      // `replaceMerge` swaps series without wiping dataZoom, legend selection or the
      // viewer's current window — `notMerge` reset all three on every theme change.
      renderer.setOption(latestOption.current, { replaceMerge: ['series'] })
      rendered.current = { ...streaming.current, count: pointCount(streaming.current.data) }
      resize = new ResizeObserver(() => renderer.resize())
      resize.observe(target)
    }).catch(() => { if (!cancelled) setError(true) })
    return () => {
      cancelled = true
      resize?.disconnect()
      instance.current?.dispose()
      instance.current = null
      rendered.current = null
    }
    // Instance is created once per mount; later option changes use the effect below.
  }, [])

  useEffect(() => {
    const renderer = instance.current
    if (!renderer) return
    const last = rendered.current
    const count = pointCount(data)
    const themeOnly = last !== null && last.dark !== dark && last.data === data
    const shrunk = last !== null && count < last.count
    rendered.current = { dark, data, count }
    if (themeOnly) {
      // A theme swap keeps the reading position: no zoom reset, no animation.
      renderer.setOption(
        { ...option, animation: reducedMotion ? false : true, animationDuration: 0, animationDurationUpdate: 0 },
        { replaceMerge: ['series'] },
      )
      return
    }
    renderer.setOption(option, { replaceMerge: ['series'] })
    // If the new result set is smaller than the window the viewer was inspecting,
    // that window now points at empty space — reset it explicitly.
    if (shrunk) renderer.setOption({ dataZoom: [{ start: 0, end: 100 }, { start: 0, end: 100 }] })
  }, [option, dark, data, reducedMotion])

  if (error) return <div role="alert" className="analytics-chart-error">图表渲染失败，请刷新后重试。</div>
  return <div ref={host} className={`analytics-echart ${className ?? ''}`} role="img" aria-label={chart.title} />
}
