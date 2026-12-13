import { BarChartOutlined, FullscreenOutlined, TableOutlined, UndoOutlined } from '@ant-design/icons'
import { Alert, Button, Empty, Input, Modal, Skeleton, Table, Tooltip, message } from 'antd'
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import {
  getPublicDashboard, queryPublicChart, unlockPublicDashboard,
  type ChartData, type PublicDashboard, type PublicQueryControl,
} from '../api/analytics'
import { ApiRequestError } from '../api/client'
import { CrossTab } from '../components/analytics/CrossTab'
import { QueryControlInput } from '../components/analytics/QueryControlInput'
import { QueryControlFrame } from '../components/analytics/QueryControlFrame'
import { ControlPanelFrame } from '../components/analytics/ControlPanelFrame'
import { hasNullCondition } from '../components/analytics/controlDefaults'
import { chartColumns } from '../components/analytics/chartLayout'
import { parsePublicUrl, valuesToPublicUrl, type ViewerValues } from '../components/analytics/publicFilters'
import './publicDashboard.css'

const EChartRenderer = lazy(() => import('../components/analytics/EChartRenderer').then((module) => ({ default: module.EChartRenderer })))
type PublicChart = PublicDashboard['charts'][number]

function PublicChartCard({ publicKey, chart, values, revision, blocked, requestId }: {
  publicKey: string; chart: PublicChart; values: ViewerValues; revision: number; blocked: boolean; requestId: string
}) {
  const [data, setData] = useState<ChartData | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [viewMode, setViewMode] = useState<'visual' | 'table'>('visual')
  const [resetTrigger, setResetTrigger] = useState(0)
  const [fullscreenOpen, setFullscreenOpen] = useState(false)
  const [hoveredRow, setHoveredRow] = useState<ChartData['rows'][number] | null>(null)
  const latestRequestId = useRef(requestId)
  latestRequestId.current = requestId
  const requestKey = JSON.stringify(values)
  useEffect(() => {
    if (blocked) return
    const controller = new AbortController()
    setLoading(true)
    setError('')
    void queryPublicChart(publicKey, chart.public_id, {
      values: JSON.parse(requestKey) as ViewerValues, request_id: latestRequestId.current,
    }, controller.signal)
      .then((result) => { if (!controller.signal.aborted) setData(result) })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : '图表查询失败')
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [blocked, chart.public_id, publicKey, requestKey, revision])

  const isEChart = !['table', 'pivot_table', 'number'].includes(chart.chart_type)
  const hasData = Boolean(data && (data.rows.length || data.points.length))
  const ohlcv = useMemo(() => {
    if (chart.chart_type !== 'candlestick' || chart.config?.chart_type !== 'candlestick' || !data?.rows.length) return null
    const cfg = chart.config
    const ordered = [...data.rows].sort((a, b) => String(a[cfg.time_field]).localeCompare(String(b[cfg.time_field])))
    const row = hoveredRow ?? ordered[ordered.length - 1]
    if (!row) return null
    const open = Number(row[cfg.open_field] ?? NaN)
    const high = Number(row[cfg.high_field] ?? NaN)
    const low = Number(row[cfg.low_field] ?? NaN)
    const close = Number(row[cfg.close_field] ?? NaN)
    const vol = cfg.volume_field ? Number(row[cfg.volume_field] ?? NaN) : null
    const pct = Number.isFinite(open) && open !== 0 && Number.isFinite(close) ? ((close - open) / open) * 100 : null
    return { time: String(row[cfg.time_field] ?? ''), open, high, low, close, vol, pct, isRise: close >= open }
  }, [chart.chart_type, chart.config, data, hoveredRow])
  const fmtNum = (val: number) => new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 }).format(val)

  return <><section className={`public-chart public-chart--${chart.chart_type}`} style={{ height: chart.height_px ?? 320, gridColumn: `span ${chartColumns(chart.grid_span, chart.chart_type)}` }} aria-label={chart.title}>
    <header>
      <h2>{chart.title}</h2>
      <span className="public-chart__state" role="status" aria-live="polite">
        {blocked ? (data ? '缺少必填条件 · 显示上次结果' : '缺少必填条件') : loading ? (data ? '正在更新…' : '加载中…') : error && data ? '上次成功结果' : null}
      </span>
      {hasData && <div className="analytics-chart__tools">
        {isEChart && <>
          <Tooltip title={viewMode === 'visual' ? '查看明细表' : '返回图表'}>
            <Button size="small" type="text" className={viewMode === 'table' ? 'is-active' : undefined} aria-label={viewMode === 'visual' ? '查看明细表' : '返回图表'} icon={viewMode === 'visual' ? <TableOutlined /> : <BarChartOutlined />} onClick={() => setViewMode((current) => current === 'visual' ? 'table' : 'visual')} />
          </Tooltip>
          {viewMode === 'visual' && <Tooltip title="重置缩放">
            <Button size="small" type="text" aria-label="重置缩放" icon={<UndoOutlined />} onClick={() => setResetTrigger((n) => n + 1)} />
          </Tooltip>}
        </>}
        <Tooltip title="全屏查看">
          <Button size="small" type="text" aria-label="全屏查看" icon={<FullscreenOutlined />} onClick={() => setFullscreenOpen(true)} />
        </Tooltip>
      </div>}
    </header>
    {ohlcv && viewMode === 'visual' && <div className="analytics-chart__ohlcv" aria-label="K 线实时行情读数">
      <span>{ohlcv.time}</span>
      <span>开<b>{fmtNum(ohlcv.open)}</b></span>
      <span>高<b>{fmtNum(ohlcv.high)}</b></span>
      <span>低<b>{fmtNum(ohlcv.low)}</b></span>
      <span>收<b className={ohlcv.isRise ? 'is-rise' : 'is-fall'}>{fmtNum(ohlcv.close)}</b></span>
      {ohlcv.pct !== null && <span className={ohlcv.isRise ? 'is-rise' : 'is-fall'}>{ohlcv.pct >= 0 ? '+' : ''}{ohlcv.pct.toFixed(2)}%</span>}
      {ohlcv.vol !== null && Number.isFinite(ohlcv.vol) && <span>量<b>{fmtNum(ohlcv.vol)}</b></span>}
    </div>}
    <div className="public-chart__body">
      {blocked && !data ? <Alert type="warning" showIcon message="请填写必填查询条件" /> : null}
      {error && !data ? <Alert type="error" showIcon message="此图表查询失败" description={error} /> : null}
      {!data && loading ? <Skeleton active paragraph={{ rows: 4 }} /> : null}
      {data && (data.rows.length || data.points.length) ? viewMode !== 'table' && chart.chart_type === 'pivot_table' && data.pivot ?
        <CrossTab pivot={data.pivot} /> : viewMode === 'table' || chart.chart_type === 'table' || chart.chart_type === 'pivot_table' ?
          <Table size="small" rowKey={(_, index) => String(index)} scroll={{ x: 'max-content', y: 350 }} pagination={false} dataSource={data.rows} columns={data.columns.map((name) => ({ title: name, dataIndex: name, key: name }))} /> : chart.chart_type === 'number' ?
            <strong className="public-chart__number">{new Intl.NumberFormat('zh-CN').format(data.points[0]?.value ?? 0)}</strong> :
            <Suspense fallback={<Skeleton active />}><EChartRenderer chart={chart} data={data} className="public-chart__echart" resetTrigger={resetTrigger} onHoverRow={chart.chart_type === 'candlestick' ? setHoveredRow : undefined} /></Suspense>
        : !loading && !error && !blocked && data ? <Empty description="当前条件下没有数据" /> : null}
    </div>
    {data?.truncated && <footer>结果已截断，请缩小筛选范围。</footer>}
    {error && data && <footer className="public-chart__stale">刷新失败，以下是上次成功结果</footer>}
  </section>
  <Modal open={fullscreenOpen} title={chart.title} footer={null} width="min(1200px, 94vw)" destroyOnHidden onCancel={() => setFullscreenOpen(false)}>
    {data && <div style={{ height: 'min(72vh, 640px)', display: 'flex', flexDirection: 'column' }}>
      {viewMode === 'table' || chart.chart_type === 'table'
        ? <Table size="small" rowKey={(_, index) => String(index)} scroll={{ x: 'max-content', y: 520 }} pagination={false} dataSource={data.rows} columns={data.columns.map((name) => ({ title: name, dataIndex: name, key: name }))} />
        : chart.chart_type === 'pivot_table' && data.pivot
          ? <CrossTab pivot={data.pivot} />
          : chart.chart_type === 'number'
            ? <strong className="public-chart__number">{new Intl.NumberFormat('zh-CN').format(data.points[0]?.value ?? 0)}</strong>
            : <Suspense fallback={<Skeleton active />}><EChartRenderer chart={chart} data={data} className="public-chart__echart" resetTrigger={resetTrigger} /></Suspense>}
    </div>}
  </Modal></>
}


function initialViewerValues(publicKey: string, dashboard: PublicDashboard): ViewerValues {
  let remembered: ViewerValues = {}
  try { remembered = JSON.parse(localStorage.getItem(`dashboard:${publicKey}:${dashboard.version}`) || '{}') as ViewerValues } catch { /* Ignore invalid memory. */ }
  return parsePublicUrl(location.search, dashboard.controls, dashboard.allow_url_parameters, remembered)
}

export function PublicDashboardPage() {
  const { publicKey = '' } = useParams()
  const [dashboard, setDashboard] = useState<PublicDashboard | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'locked' | 'expired'>('loading')
  const [password, setPassword] = useState('')
  const [draft, setDraft] = useState<ViewerValues>({})
  const [applied, setApplied] = useState<ViewerValues>({})
  const [refresh, setRefresh] = useState(0)
  const [requestId, setRequestId] = useState(() => crypto.randomUUID())
  const [more, setMore] = useState(false)
  const debounce = useRef<number | null>(null)

  useEffect(() => {
    const meta = document.createElement('meta')
    meta.name = 'robots'; meta.content = 'noindex,nofollow'; document.head.append(meta)
    return () => meta.remove()
  }, [])

  useEffect(() => {
    let active = true
    void getPublicDashboard(publicKey).then((result) => {
      if (!active) return
      setDashboard(result)
      const values = initialViewerValues(publicKey, result)
      setDraft(values); setApplied(values); setState('ready')
    }).catch((cause: unknown) => {
      if (active) setState(cause instanceof ApiRequestError && cause.status === 401 ? 'locked' : 'expired')
    })
    return () => { active = false }
  }, [publicKey])

  useEffect(() => {
    if (!dashboard) return
    const previous = document.documentElement.dataset.theme
    if (dashboard.theme !== 'system') document.documentElement.dataset.theme = dashboard.theme
    return () => { if (previous) document.documentElement.dataset.theme = previous; else delete document.documentElement.dataset.theme }
  }, [dashboard])

  useEffect(() => {
    if (!dashboard?.refresh_seconds) return
    const timer = window.setInterval(() => { setRequestId(crypto.randomUUID()); setRefresh((current) => current + 1) }, dashboard.refresh_seconds * 1000)
    return () => window.clearInterval(timer)
  }, [dashboard])

  const controls = useMemo(() => [...(dashboard?.controls ?? [])].sort((a, b) => a.position - b.position), [dashboard])
  const urlLocked = (control: PublicQueryControl) => Boolean(
    dashboard?.allow_url_parameters && !dashboard.allow_viewer_edit_url && control.allow_url
    && new URLSearchParams(location.search).has(`p.${control.parameter_name}`),
  )
  const missing = controls.filter((control) => {
    if (control.operator === 'IS_NULL' || control.operator === 'NOT_NULL') return false
    const value = applied[control.parameter_name]
    if (control.control_type === 'compound') {
      const hasStaticNull = hasNullCondition(control.compound_group)
      return control.required && !hasStaticNull && (!value || typeof value !== 'object' || !Object.values(value).some((item) => item != null && item !== ''))
    }
    return control.required && (value == null || value === '' || (Array.isArray(value) && value.length === 0))
  })

  function apply(values: ViewerValues) {
    setApplied(values)
    setRequestId(crypto.randomUUID())
    if (!dashboard) return
    try { localStorage.setItem(`dashboard:${publicKey}:${dashboard.version}`, JSON.stringify(values)) } catch { /* Storage may be unavailable. */ }
    if (dashboard.allow_url_parameters && dashboard.allow_viewer_edit_url) {
      history.replaceState(null, '', valuesToPublicUrl(location.pathname, controls, values))
    }
  }

  function change(control: PublicQueryControl, value: ViewerValues[string]) {
    const next = { ...draft, [control.parameter_name]: value }
    const changed = new Set([control.id])
    let found = true
    while (found) {
      found = false
      for (const child of controls) if (!child.locked && !urlLocked(child) && child.depends_on.some((parent) => changed.has(parent)) && !changed.has(child.id)) {
        next[child.parameter_name] = null; changed.add(child.id); found = true
      }
    }
    if (changed.size > 1) message.info('上级条件已改变，下级条件已清空')
    setDraft(next)
    if (control.trigger === 'immediate') {
      if (debounce.current) window.clearTimeout(debounce.current)
      debounce.current = window.setTimeout(() => apply(next), 350)
    }
  }

  async function unlock() {
    try {
      await unlockPublicDashboard(publicKey, password)
      const result = await getPublicDashboard(publicKey)
      const values = initialViewerValues(publicKey, result)
      setDashboard(result); setDraft(values); setApplied(values); setState('ready')
    } catch (cause) {
      if (cause instanceof ApiRequestError && cause.status === 404) setState('expired')
      else message.error('访问密码不正确或暂时无法打开看板')
    }
  }

  if (state === 'loading') return <main className="public-dashboard-state"><Skeleton active /></main>
  if (state === 'expired') return <main className="public-dashboard-state"><h1>链接已失效或已停止发布</h1><p>请向看板发布者获取新的访问地址。</p></main>
  if (state === 'locked') return <main className="public-dashboard-state"><h1>此看板需要访问密码</h1><Input.Password aria-label="访问密码" value={password} onChange={(event) => setPassword(event.target.value)} onPressEnter={() => void unlock()} /><Button type="primary" onClick={() => void unlock()}>打开看板</Button></main>
  if (!dashboard) return null
  return <main className="public-dashboard" aria-label="已发布数据看板">
    <header className="public-dashboard__header"><div>{dashboard.show_title && <h1>{dashboard.name}</h1>}{dashboard.show_updated_at && dashboard.updated_at && <span>发布内容更新于 {new Date(dashboard.updated_at).toLocaleString('zh-CN')}</span>}</div><div className="public-dashboard__actions"><Button onClick={() => { setRequestId(crypto.randomUUID()); setRefresh((current) => current + 1) }}>刷新数据</Button><Button onClick={() => void document.documentElement.requestFullscreen?.()}>全屏</Button></div></header>
    {!!controls.length && <ControlPanelFrame layout={dashboard.control_panel_layout} label="查询控件"><div className="public-dashboard__filter-head"><strong>查询条件</strong><span>当前生效 {Object.values(applied).filter((value) => value != null && value !== '').length} 项</span><Button type="link" onClick={() => { const values = Object.fromEntries(controls.map((control) => [control.parameter_name, control.locked || urlLocked(control) ? applied[control.parameter_name] ?? control.default_value ?? null : null])); setDraft(values); apply(values) }}>一键清空</Button><Button type="link" onClick={() => { const values = Object.fromEntries(controls.map((control) => [control.parameter_name, control.locked || urlLocked(control) ? applied[control.parameter_name] ?? control.default_value ?? null : control.default_value ?? null])); setDraft(values); apply(values) }}>恢复默认</Button></div><div className="public-dashboard__filter-grid">{controls.filter((_, index) => more || index < 5).map((control) => <QueryControlFrame key={control.id} control={{ ...control, locked: control.locked || urlLocked(control) }}><QueryControlInput control={control} publicKey={publicKey} value={draft[control.parameter_name]} allValues={draft} disabled={control.locked || urlLocked(control) || !control.allow_viewer_edit} onChange={(next) => change(control, next)} /></QueryControlFrame>)}</div><div className="public-dashboard__filter-foot">{controls.length > 5 && <Button type="link" onClick={() => setMore((current) => !current)}>{more ? '收起筛选' : '更多筛选'}</Button>}{missing.length > 0 && <span role="alert">请填写：{missing.map((item) => item.name).join('、')}</span>}{controls.some((control) => control.trigger === 'submit') && <Button type="primary" onClick={() => apply(draft)}>查询</Button>}</div></ControlPanelFrame>}
    <div className="public-dashboard__canvas">{dashboard.charts.map((chart) => {
      const relevant = Object.fromEntries(controls.filter((control) => control.affected_charts?.includes(chart.public_id)).map((control) => [control.parameter_name, applied[control.parameter_name] ?? null]))
      return <PublicChartCard key={chart.public_id} publicKey={publicKey} chart={chart} values={relevant} revision={refresh} blocked={missing.some((control) => control.affected_charts?.includes(chart.public_id))} requestId={requestId} />
    })}</div>
  </main>
}
