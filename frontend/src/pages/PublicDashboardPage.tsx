import {
  BarChartOutlined,
  DownOutlined,
  FilterOutlined,
  FullscreenOutlined,
  MoonOutlined,
  ReloadOutlined,
  SunOutlined,
  TableOutlined,
  UndoOutlined,
  UpOutlined,
} from '@ant-design/icons'
import { Alert, Button, Empty, Input, Modal, Skeleton, Table, Tooltip, message } from 'antd'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import {
  getPublicDashboard, queryPublicChart, unlockPublicDashboard,
  type ChartData, type PublicDashboard, type PublicQueryControl,
} from '../api/analytics'
import { ApiRequestError } from '../api/client'
import {
  CANDLESTICK_HISTORY_BATCH,
  extractCandlestickReadout,
  formatCandlestickSubtitle,
  mergeCandlestickHistory,
} from '../components/analytics/candlestickMeta'
import { CandlestickTerminalBar } from '../components/analytics/CandlestickTerminalBar'
import { CrossTab } from '../components/analytics/CrossTab'
import { QueryControlInput } from '../components/analytics/QueryControlInput'
import { QueryControlFrame } from '../components/analytics/QueryControlFrame'
import { ControlPanelFrame } from '../components/analytics/ControlPanelFrame'
import type { VisibleSpanRequest } from '../components/analytics/EChartRenderer'
import { hasNullCondition } from '../components/analytics/controlDefaults'
import { chartColumns } from '../components/analytics/chartLayout'
import { parsePublicUrl, valuesToPublicUrl, type ViewerValues } from '../components/analytics/publicFilters'
import type { MarketColorScheme } from '../components/theme/themeContext'
import './publicDashboard.css'

const EChartRenderer = lazy(() => import('../components/analytics/EChartRenderer').then((module) => ({ default: module.EChartRenderer })))
type PublicChart = PublicDashboard['charts'][number]

function activeValueCount(values: ViewerValues): number {
  return Object.values(values).filter((item) => {
    if (item == null || item === '') return false
    if (Array.isArray(item)) return item.length > 0
    if (typeof item === 'object') return Object.values(item).some((nested) => nested != null && nested !== '')
    return true
  }).length
}

function PublicChartCard({ publicKey, chart, values, revision, blocked, requestId }: {
  publicKey: string; chart: PublicChart; values: ViewerValues; revision: number; blocked: boolean; requestId: string
}) {
  const [data, setData] = useState<ChartData | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(!blocked)
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMoreHistory, setHasMoreHistory] = useState(false)
  const [viewMode, setViewMode] = useState<'visual' | 'table'>('visual')
  const [resetTrigger, setResetTrigger] = useState(0)
  const [activeRangeKey, setActiveRangeKey] = useState<string | null>('3M')
  const [visibleSpanRequest, setVisibleSpanRequest] = useState<VisibleSpanRequest | null>(null)
  const [fullscreenOpen, setFullscreenOpen] = useState(false)
  const [hoveredRow, setHoveredRow] = useState<ChartData['rows'][number] | null>(null)
  const requestKey = JSON.stringify(values)
  const versionRef = useRef(0)
  const historyController = useRef<AbortController | null>(null)
  const isCandlestick = chart.chart_type === 'candlestick' && chart.config?.chart_type === 'candlestick'
  const candlestickTimeField = chart.config?.chart_type === 'candlestick' ? chart.config.time_field : null

  useEffect(() => {
    historyController.current?.abort()
    setLoadingMore(false)
    if (blocked) { setLoading(false); return }
    const controller = new AbortController()
    const version = ++versionRef.current
    setLoading(true); setError('')
    const parsedValues = JSON.parse(requestKey) as ViewerValues
    void queryPublicChart(
      publicKey,
      chart.public_id,
      {
        values: parsedValues,
        request_id: requestId,
        ...(isCandlestick ? { limit_override: CANDLESTICK_HISTORY_BATCH } : {}),
      },
      controller.signal,
    )
      .then((result) => {
        if (!controller.signal.aborted && version === versionRef.current) {
          setData(result)
          setHasMoreHistory(isCandlestick && result.truncated)
          setActiveRangeKey('3M')
          setHoveredRow(null)
        }
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted && version === versionRef.current) {
          setError(cause instanceof Error ? cause.message : '图表查询失败')
        }
      })
      .finally(() => {
        if (!controller.signal.aborted && version === versionRef.current) setLoading(false)
      })
    return () => {
      controller.abort()
      historyController.current?.abort()
    }
  }, [blocked, chart.public_id, publicKey, requestKey, revision, requestId, isCandlestick])

  const loadMoreHistory = useCallback(
    async (oldestTime: string) => {
      if (!isCandlestick || !candlestickTimeField || loadingMore || !hasMoreHistory || blocked) return
      historyController.current?.abort()
      const controller = new AbortController()
      historyController.current = controller
      const version = versionRef.current
      setLoadingMore(true)
      try {
        const parsedValues = JSON.parse(requestKey) as ViewerValues
        const older = await queryPublicChart(
          publicKey,
          chart.public_id,
          {
            values: parsedValues,
            request_id: requestId,
            before_time: oldestTime,
            limit_override: CANDLESTICK_HISTORY_BATCH,
          },
          controller.signal,
        )
        if (controller.signal.aborted || version !== versionRef.current) return
        setData((prev) => {
          if (!prev) return older
          const merged = mergeCandlestickHistory(prev.rows, older.rows, candlestickTimeField)
          setHasMoreHistory(older.truncated && merged.addedCount > 0)
          return {
            ...prev,
            rows: merged.rows,
            truncated: older.truncated && merged.addedCount > 0,
          }
        })
      } catch {
        // Keep current bars visible on incremental network hiccup.
      } finally {
        if (!controller.signal.aborted && version === versionRef.current) setLoadingMore(false)
      }
    },
    [isCandlestick, candlestickTimeField, loadingMore, hasMoreHistory, blocked, requestKey, publicKey, chart.public_id, requestId],
  )

  const handleSelectRange = useCallback((key: string, bars: number | null) => {
    setActiveRangeKey(key)
    setVisibleSpanRequest((prev) => ({ bars, nonce: (prev?.nonce ?? 0) + 1 }))
  }, [])

  const isEChart = !['table', 'pivot_table', 'number'].includes(chart.chart_type)
  const hasData = Boolean(data && (data.rows.length || data.points.length))
  const ohlcv = useMemo(() => {
    if (!isCandlestick || chart.config?.chart_type !== 'candlestick' || !data?.rows.length) return null
    return extractCandlestickReadout(chart.config, data.rows, hoveredRow)
  }, [isCandlestick, chart.config, data, hoveredRow])
  const chartHeading =
    chart.chart_type === 'candlestick' && ohlcv?.title
      ? `${chart.title} · ${formatCandlestickSubtitle(ohlcv, hoveredRow !== null)}`
      : chart.title

  return (
    <>
      <section
        className={`public-chart public-chart--${chart.chart_type}`}
        style={{ height: chart.height_px ?? 360, gridColumn: `span ${chartColumns(chart.grid_span, chart.chart_type)}` }}
        aria-label={chart.title}
      >
        <header>
          <div className="public-chart__heading">
            <h2>{chartHeading}</h2>
            <span className="public-chart__state" role="status" aria-live="polite">
              {blocked ? (data ? '缺少必填条件 · 显示上次结果' : '缺少必填条件') : loading ? (data ? '正在更新…' : '加载中…') : error && data ? '上次成功结果' : null}
            </span>
          </div>
          {hasData && (
            <div className="analytics-chart__tools">
              {isEChart && (
                <>
                  <Tooltip title={viewMode === 'visual' ? '查看明细表' : '返回图表'}>
                    <Button
                      size="small"
                      type="text"
                      className={viewMode === 'table' ? 'is-active' : undefined}
                      aria-label={viewMode === 'visual' ? '查看明细表' : '返回图表'}
                      icon={viewMode === 'visual' ? <TableOutlined /> : <BarChartOutlined />}
                      onClick={() => setViewMode((current) => (current === 'visual' ? 'table' : 'visual'))}
                    />
                  </Tooltip>
                  {viewMode === 'visual' && (
                    <Tooltip title="重置视图">
                      <Button
                        size="small"
                        type="text"
                        aria-label="重置缩放"
                        icon={<UndoOutlined />}
                        onClick={() => {
                          setActiveRangeKey('3M')
                          setResetTrigger((n) => n + 1)
                        }}
                      />
                    </Tooltip>
                  )}
                </>
              )}
              <Tooltip title="全屏查看">
                <Button size="small" type="text" aria-label="全屏查看" icon={<FullscreenOutlined />} onClick={() => setFullscreenOpen(true)} />
              </Tooltip>
            </div>
          )}
        </header>

        {ohlcv && viewMode === 'visual' && (
          <CandlestickTerminalBar
            readout={ohlcv}
            totalBars={data?.rows.length ?? 0}
            hasMoreHistory={hasMoreHistory}
            loadingMore={loadingMore}
            activeRangeKey={activeRangeKey}
            onSelectRange={handleSelectRange}
          />
        )}

        <div className="public-chart__body">
          {blocked && !data ? <Alert type="warning" showIcon message="请填写必填查询条件" /> : null}
          {error && !data ? <Alert type="error" showIcon message="此图表查询失败" description={error} /> : null}
          {!data && loading ? <Skeleton active paragraph={{ rows: 4 }} /> : null}
          {data && (data.rows.length || data.points.length) ? (
            viewMode !== 'table' && chart.chart_type === 'pivot_table' && data.pivot ? (
              <CrossTab pivot={data.pivot} />
            ) : viewMode === 'table' || chart.chart_type === 'table' || chart.chart_type === 'pivot_table' ? (
              <Table
                size="small"
                rowKey={(_, index) => String(index)}
                scroll={{ x: 'max-content', y: 350 }}
                pagination={false}
                dataSource={data.rows}
                columns={data.columns.map((name) => ({ title: name, dataIndex: name, key: name }))}
              />
            ) : chart.chart_type === 'number' ? (
              <strong className="public-chart__number">
                {new Intl.NumberFormat('zh-CN').format(data.points[0]?.value ?? 0)}
              </strong>
            ) : (
              <Suspense fallback={<Skeleton active />}>
                <EChartRenderer
                  chart={chart}
                  data={data}
                  className="public-chart__echart"
                  resetTrigger={resetTrigger}
                  onHoverRow={isCandlestick ? setHoveredRow : undefined}
                  hasMoreHistory={hasMoreHistory}
                  loadingMoreHistory={loadingMore}
                  onLoadMoreHistory={isCandlestick ? (oldest) => void loadMoreHistory(oldest) : undefined}
                  visibleSpanRequest={visibleSpanRequest}
                />
              </Suspense>
            )
          ) : !loading && !error && !blocked && data ? (
            <Empty description="当前条件下没有数据" />
          ) : null}
        </div>
        {data?.truncated && !isCandlestick && <footer>结果已截断，请缩小筛选范围。</footer>}
        {error && data && <footer className="public-chart__stale">刷新失败，以下是上次成功结果</footer>}
      </section>

      <Modal
        open={fullscreenOpen}
        title={chartHeading}
        footer={null}
        width="min(1240px, 96vw)"
        destroyOnHidden
        onCancel={() => setFullscreenOpen(false)}
      >
        {data && (
          <div style={{ height: 'min(76vh, 680px)', display: 'flex', flexDirection: 'column' }}>
            {ohlcv && viewMode === 'visual' && (
              <CandlestickTerminalBar
                readout={ohlcv}
                totalBars={data.rows.length}
                hasMoreHistory={hasMoreHistory}
                loadingMore={loadingMore}
                activeRangeKey={activeRangeKey}
                onSelectRange={handleSelectRange}
              />
            )}
            {viewMode === 'table' || chart.chart_type === 'table' ? (
              <Table
                size="small"
                rowKey={(_, index) => String(index)}
                scroll={{ x: 'max-content', y: 520 }}
                pagination={false}
                dataSource={data.rows}
                columns={data.columns.map((name) => ({ title: name, dataIndex: name, key: name }))}
              />
            ) : chart.chart_type === 'pivot_table' && data.pivot ? (
              <CrossTab pivot={data.pivot} />
            ) : chart.chart_type === 'number' ? (
              <strong className="public-chart__number">
                {new Intl.NumberFormat('zh-CN').format(data.points[0]?.value ?? 0)}
              </strong>
            ) : (
              <Suspense fallback={<Skeleton active />}>
                <EChartRenderer
                  chart={chart}
                  data={data}
                  className="public-chart__echart"
                  resetTrigger={resetTrigger}
                  onHoverRow={isCandlestick ? setHoveredRow : undefined}
                  hasMoreHistory={hasMoreHistory}
                  loadingMoreHistory={loadingMore}
                  onLoadMoreHistory={isCandlestick ? (oldest) => void loadMoreHistory(oldest) : undefined}
                  visibleSpanRequest={visibleSpanRequest}
                />
              </Suspense>
            )}
          </div>
        )}
      </Modal>
    </>
  )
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
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false)
  const [viewerTheme, setViewerTheme] = useState<'light' | 'dark'>(() =>
    document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
  )
  const [marketScheme, setMarketScheme] = useState<MarketColorScheme>(() =>
    document.documentElement.dataset.marketPalette === 'intl' ? 'intl' : 'cn',
  )
  const debounce = useRef<number | null>(null)

  useEffect(() => {
    return () => { if (debounce.current) window.clearTimeout(debounce.current) }
  }, [])

  useEffect(() => {
    let active = true
    void getPublicDashboard(publicKey).then((result) => {
      if (!active) return
      setDashboard(result)
      const values = initialViewerValues(publicKey, result)
      setDraft(values); setApplied(values); setState('ready')
      if (result.theme === 'dark' || result.theme === 'light') {
        setViewerTheme(result.theme)
      }
    }).catch((cause: unknown) => {
      if (active) setState(cause instanceof ApiRequestError && cause.status === 401 ? 'locked' : 'expired')
    })
    return () => { active = false }
  }, [publicKey])

  useEffect(() => {
    const prevTheme = document.documentElement.dataset.theme
    const prevPalette = document.documentElement.dataset.marketPalette
    document.documentElement.dataset.theme = viewerTheme
    document.documentElement.dataset.marketPalette = marketScheme
    return () => {
      if (prevTheme) document.documentElement.dataset.theme = prevTheme
      else delete document.documentElement.dataset.theme
      if (prevPalette) document.documentElement.dataset.marketPalette = prevPalette
      else delete document.documentElement.dataset.marketPalette
    }
  }, [viewerTheme, marketScheme])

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
    setMobileFiltersOpen(false)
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

  const activeCount = activeValueCount(applied)
  const hasSubmit = controls.some((control) => control.trigger === 'submit')
  const hiddenCount = Math.max(0, controls.length - 5)
  const filterExpandedOnMobile = mobileFiltersOpen || missing.length > 0

  return (
    <main className="public-dashboard" aria-label="已发布数据看板">
      <header className="public-dashboard__header">
        <div className="public-dashboard__brand">
          <div className="public-dashboard__brand-row">
            <span className="public-dashboard__live-dot" aria-hidden="true" />
            {dashboard.show_title && <h1>{dashboard.name}</h1>}
          </div>
          {dashboard.show_updated_at && dashboard.updated_at && (
            <span className="public-dashboard__timestamp">
              行情终端 · 更新于 {new Date(dashboard.updated_at).toLocaleString('zh-CN')}
            </span>
          )}
        </div>
        <div className="public-dashboard__actions">
          <div className="public-dashboard__terminal-switch" role="group" aria-label="涨跌配色">
            <button
              type="button"
              className={marketScheme === 'cn' ? 'is-active' : undefined}
              onClick={() => setMarketScheme('cn')}
              title="A 股红涨绿跌"
            >
              红涨
            </button>
            <button
              type="button"
              className={marketScheme === 'intl' ? 'is-active' : undefined}
              onClick={() => setMarketScheme('intl')}
              title="国际绿涨红跌"
            >
              绿涨
            </button>
          </div>
          <Tooltip title={viewerTheme === 'dark' ? '切换浅色终端' : '切换暗色终端'}>
            <Button
              size="small"
              icon={viewerTheme === 'dark' ? <SunOutlined /> : <MoonOutlined />}
              onClick={() => setViewerTheme((current) => (current === 'dark' ? 'light' : 'dark'))}
              aria-label="切换深浅色主题"
            />
          </Tooltip>
          <Button
            size="small"
            icon={<ReloadOutlined />}
            onClick={() => { setRequestId(crypto.randomUUID()); setRefresh((current) => current + 1) }}
          >
            刷新
          </Button>
          <Button
            size="small"
            icon={<FullscreenOutlined />}
            onClick={() => void document.documentElement.requestFullscreen?.()}
          >
            全屏
          </Button>
        </div>
      </header>

      {!!controls.length && (
        <ControlPanelFrame
          layout={dashboard.control_panel_layout}
          className={filterExpandedOnMobile ? 'is-mobile-open' : undefined}
          label="查询控件"
        >
          <div className="public-dashboard__filter-head">
            <div className="public-dashboard__filter-title">
              <FilterOutlined aria-hidden="true" />
              <strong>查询条件</strong>
              <span className="public-dashboard__filter-badge">生效 {activeCount} 项</span>
            </div>
            <div className="public-dashboard__filter-tools">
              <Button
                size="small"
                type="text"
                onClick={() => {
                  const values = Object.fromEntries(controls.map((control) => [control.parameter_name, control.locked || urlLocked(control) ? applied[control.parameter_name] ?? control.default_value ?? null : null]))
                  setDraft(values); apply(values)
                }}
              >
                清空
              </Button>
              <Button
                size="small"
                type="text"
                onClick={() => {
                  const values = Object.fromEntries(controls.map((control) => [control.parameter_name, control.locked || urlLocked(control) ? applied[control.parameter_name] ?? control.default_value ?? null : control.default_value ?? null]))
                  setDraft(values); apply(values)
                }}
              >
                重置
              </Button>
              <Button
                size="small"
                type="text"
                className="public-dashboard__mobile-toggle"
                icon={filterExpandedOnMobile ? <UpOutlined /> : <DownOutlined />}
                onClick={() => setMobileFiltersOpen((current) => !current)}
              >
                {filterExpandedOnMobile ? '收起' : '展开'}
              </Button>
            </div>
          </div>

          <div className="public-dashboard__filter-body">
            <div className="public-dashboard__filter-grid">
              {controls.filter((_, index) => more || index < 5).map((control) => (
                <QueryControlFrame key={control.id} control={{ ...control, locked: control.locked || urlLocked(control) }}>
                  <QueryControlInput
                    control={control}
                    publicKey={publicKey}
                    value={draft[control.parameter_name]}
                    allValues={draft}
                    disabled={control.locked || urlLocked(control) || !control.allow_viewer_edit}
                    onChange={(next) => change(control, next)}
                  />
                </QueryControlFrame>
              ))}
              {(hiddenCount > 0 || hasSubmit) && (
                <div className="public-dashboard__filter-inline-actions">
                  {hiddenCount > 0 && (
                    <Button
                      size="small"
                      type="text"
                      icon={more ? <UpOutlined /> : <DownOutlined />}
                      onClick={() => setMore((current) => !current)}
                    >
                      {more ? '收起筛选' : `更多筛选 (${hiddenCount})`}
                    </Button>
                  )}
                  {hasSubmit && <Button type="primary" onClick={() => apply(draft)}>查询</Button>}
                </div>
              )}
            </div>
            {missing.length > 0 && (
              <div className="public-dashboard__filter-alert" role="alert">
                请填写：{missing.map((item) => item.name).join('、')}
              </div>
            )}
          </div>
        </ControlPanelFrame>
      )}

      <div className="public-dashboard__canvas">
        {dashboard.charts.map((chart) => {
          const relevant = Object.fromEntries(controls.filter((control) => control.affected_charts?.includes(chart.public_id)).map((control) => [control.parameter_name, applied[control.parameter_name] ?? null]))
          return (
            <PublicChartCard
              key={chart.public_id}
              publicKey={publicKey}
              chart={chart}
              values={relevant}
              revision={refresh}
              blocked={missing.some((control) => control.affected_charts?.includes(chart.public_id))}
              requestId={requestId}
            />
          )
        })}
      </div>
    </main>
  )
}
