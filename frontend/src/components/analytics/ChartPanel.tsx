import {
  BarChartOutlined,
  DownloadOutlined,
  FullscreenOutlined,
  TableOutlined,
  UndoOutlined,
} from '@ant-design/icons'
import { Alert, Button, Empty, Modal, Skeleton, Table, Tooltip } from 'antd'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { queryChart, readChartData, type Chart, type ChartData, type FilterCondition } from '../../api/analytics'
import {
  CANDLESTICK_HISTORY_BATCH,
  extractCandlestickReadout,
  formatCandlestickSubtitle,
  mergeCandlestickHistory,
} from './candlestickMeta'
import { CandlestickTerminalBar } from './CandlestickTerminalBar'
import { chartColumns } from './chartLayout'
import { CrossTab } from './CrossTab'
import type { VisibleSpanRequest } from './EChartRenderer'
import type { ViewerValues } from './publicFilters'

const EChartRenderer = lazy(() => import('./EChartRenderer').then((module) => ({ default: module.EChartRenderer })))

interface Props {
  chart: Chart
  globalFilters?: FilterCondition[]
  controlValues?: ViewerValues
  blocked?: boolean
  editable?: boolean
  onEdit?: () => void
  onDelete?: () => void
  fillHeight?: boolean
  showEditAction?: boolean
}

const formatNumber = (value: number) => new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 }).format(value)

function exportRowsCsv(title: string, columns: string[], rows: ChartData['rows']) {
  const escape = (val: unknown) => `"${String(val ?? '').replaceAll('"', '""')}"`
  const lines = [
    columns.map(escape).join(','),
    ...rows.slice(0, 5000).map((row) => columns.map((col) => escape(row[col])).join(',')),
  ]
  const blob = new Blob(['\ufeff', lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `${title || 'chart'}.csv`
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

export function ChartPanel({
  chart,
  globalFilters = [],
  controlValues = {},
  blocked = false,
  editable,
  onEdit,
  onDelete,
  fillHeight = false,
  showEditAction = true,
}: Props) {
  const [data, setData] = useState<ChartData | null>(null)
  const [error, setError] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMoreHistory, setHasMoreHistory] = useState(false)
  const [viewMode, setViewMode] = useState<'visual' | 'table'>('visual')
  const [resetTrigger, setResetTrigger] = useState(0)
  const [activeRangeKey, setActiveRangeKey] = useState<string | null>('3M')
  const [visibleSpanRequest, setVisibleSpanRequest] = useState<VisibleSpanRequest | null>(null)
  const [fullscreenOpen, setFullscreenOpen] = useState(false)
  const [hoveredRow, setHoveredRow] = useState<ChartData['rows'][number] | null>(null)
  const requestVersion = useRef(0)
  const activeRequest = useRef<AbortController | null>(null)
  const historyRequest = useRef<AbortController | null>(null)
  const filtersKey = JSON.stringify(globalFilters)
  const controlsKey = JSON.stringify(controlValues)
  const isCandlestick = chart.chart_type === 'candlestick' && chart.config?.chart_type === 'candlestick'
  const candlestickTimeField = chart.config?.chart_type === 'candlestick' ? chart.config.time_field : null

  const reload = useCallback(async () => {
    activeRequest.current?.abort()
    historyRequest.current?.abort()
    setLoadingMore(false)
    if (blocked) {
      setLoading(false)
      return
    }
    const controller = new AbortController()
    activeRequest.current = controller
    const version = ++requestVersion.current
    setLoading(true)
    setError(false)
    try {
      const filters = JSON.parse(filtersKey) as FilterCondition[]
      const controls = JSON.parse(controlsKey) as ViewerValues
      const result = isCandlestick
        ? await queryChart(
            chart.id,
            {
              global_filters: filters,
              control_values: controls,
              limit_override: CANDLESTICK_HISTORY_BATCH,
            },
            controller.signal,
          )
        : filters.length || Object.keys(controls).length
          ? await queryChart(chart.id, { global_filters: filters, control_values: controls }, controller.signal)
          : await readChartData(chart.id, controller.signal)
      if (!controller.signal.aborted && version === requestVersion.current) {
        setData(result)
        setHasMoreHistory(isCandlestick && result.truncated)
        setActiveRangeKey('3M')
        setHoveredRow(null)
      }
    } catch {
      if (!controller.signal.aborted && version === requestVersion.current) setError(true)
    } finally {
      if (!controller.signal.aborted && version === requestVersion.current) setLoading(false)
    }
  }, [chart.id, filtersKey, controlsKey, blocked, isCandlestick])

  useEffect(() => {
    void reload()
    return () => {
      activeRequest.current?.abort()
      historyRequest.current?.abort()
      requestVersion.current += 1
    }
  }, [reload])

  const loadMoreHistory = useCallback(
    async (oldestTime: string) => {
      if (!isCandlestick || !candlestickTimeField || loadingMore || !hasMoreHistory || blocked) return
      historyRequest.current?.abort()
      const controller = new AbortController()
      historyRequest.current = controller
      const version = requestVersion.current
      setLoadingMore(true)
      try {
        const filters = JSON.parse(filtersKey) as FilterCondition[]
        const controls = JSON.parse(controlsKey) as ViewerValues
        const older = await queryChart(
          chart.id,
          {
            global_filters: filters,
            control_values: controls,
            before_time: oldestTime,
            limit_override: CANDLESTICK_HISTORY_BATCH,
          },
          controller.signal,
        )
        if (controller.signal.aborted || version !== requestVersion.current) return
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
        // Non-blocking: leave already-loaded bars intact so user keeps smooth interaction.
      } finally {
        if (!controller.signal.aborted && version === requestVersion.current) setLoadingMore(false)
      }
    },
    [isCandlestick, candlestickTimeField, loadingMore, hasMoreHistory, blocked, filtersKey, controlsKey, chart.id],
  )

  const handleSelectRange = useCallback((key: string, bars: number | null) => {
    setActiveRangeKey(key)
    setVisibleSpanRequest((prev) => ({ bars, nonce: (prev?.nonce ?? 0) + 1 }))
  }, [])

  const isEChart = !['table', 'pivot_table', 'number'].includes(chart.chart_type)
  const hasData = Boolean(data && (data.points.length || data.rows.length))

  const ohlcv = useMemo(() => {
    if (!isCandlestick || chart.config?.chart_type !== 'candlestick' || !data?.rows.length) {
      return null
    }
    return extractCandlestickReadout(chart.config, data.rows, hoveredRow)
  }, [isCandlestick, chart.config, data, hoveredRow])

  const subtitle =
    chart.chart_type === 'table'
      ? '数据明细'
      : chart.chart_type === 'candlestick'
        ? formatCandlestickSubtitle(ohlcv, hoveredRow !== null)
        : chart.metric ?? chart.chart_type
  const modalTitle =
    chart.chart_type === 'candlestick' && ohlcv?.title ? `${chart.title} · ${ohlcv.title}` : chart.title

  return (
    <>
      <section
        className={`analytics-chart analytics-chart--${chart.chart_type}`}
        style={{
          height: fillHeight ? '100%' : chart.height_px ?? 320,
          gridColumn: fillHeight ? undefined : `span ${chartColumns(chart.grid_span, chart.chart_type)}`,
        }}
        aria-label={chart.title}
      >
        <header className="analytics-chart__header">
          <div>
            <h3>{chart.title}</h3>
            <span>{subtitle}</span>
          </div>
          <div className="analytics-chart__state" role="status" aria-live="polite">
            {blocked
              ? data
                ? '等待必填条件 · 显示上次结果'
                : '等待必填条件'
              : loading
                ? data
                  ? '正在更新…'
                  : '加载中…'
                : error && data
                  ? '上次成功结果'
                  : null}
          </div>
          {hasData && (
            <div className="analytics-chart__tools" onClick={(event) => event.stopPropagation()}>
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
              {data && data.rows.length > 0 && (
                <Tooltip title="导出 CSV">
                  <Button
                    size="small"
                    type="text"
                    aria-label="导出 CSV"
                    icon={<DownloadOutlined />}
                    onClick={() => exportRowsCsv(chart.title, data.columns, data.rows)}
                  />
                </Tooltip>
              )}
              <Tooltip title="全屏查看">
                <Button
                  size="small"
                  type="text"
                  aria-label="全屏查看"
                  icon={<FullscreenOutlined />}
                  onClick={() => setFullscreenOpen(true)}
                />
              </Tooltip>
            </div>
          )}
          {editable && (
            <div className="analytics-chart__actions" onClick={(event) => event.stopPropagation()}>
              {showEditAction && (
                <Button size="small" type="text" onClick={onEdit}>
                  编辑
                </Button>
              )}
              <Button size="small" type="text" danger onClick={onDelete}>
                删除
              </Button>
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

        <div className="analytics-chart__body">
          {!!chart.filters?.length && (
            <div className="analytics-chart__filters">
              图表筛选：
              {chart.filters
                .map((item) => `${item.field} ${item.operator} ${Array.isArray(item.value) ? item.value.join('～') : item.value ?? ''}`)
                .join('；')}
            </div>
          )}
          {blocked && !data ? (
            <Alert type="warning" showIcon message="请填写此图表所需的查询条件" />
          ) : loading && !data ? (
            <Skeleton active paragraph={{ rows: 4 }} title={false} />
          ) : error && !data ? (
            <Alert
              type="error"
              showIcon
              message="图表加载失败"
              action={
                <Button size="small" onClick={() => void reload()}>
                  重试
                </Button>
              }
            />
          ) : !hasData || !data ? (
            <Empty description="当前数据集没有可展示的数据" />
          ) : (
            <>
              <ChartVisual
                chart={chart}
                data={data}
                forceTable={viewMode === 'table'}
                resetTrigger={resetTrigger}
                onHoverRow={isCandlestick ? setHoveredRow : undefined}
                hasMoreHistory={hasMoreHistory}
                loadingMoreHistory={loadingMore}
                onLoadMoreHistory={isCandlestick ? (oldest) => void loadMoreHistory(oldest) : undefined}
                visibleSpanRequest={visibleSpanRequest}
              />
              {error && (
                <p className="analytics-chart__stale">
                  刷新失败，以下是上次成功结果{' '}
                  <Button size="small" type="link" onClick={() => void reload()}>
                    重试
                  </Button>
                </p>
              )}
            </>
          )}
        </div>
        {data?.truncated && !loading && !isCandlestick && (
          <footer className="analytics-chart__note">结果已截断；请缩小筛选范围。</footer>
        )}
      </section>

      <Modal
        open={fullscreenOpen}
        title={modalTitle}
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
            <ChartVisual
              chart={chart}
              data={data}
              forceTable={viewMode === 'table'}
              resetTrigger={resetTrigger}
              onHoverRow={isCandlestick ? setHoveredRow : undefined}
              hasMoreHistory={hasMoreHistory}
              loadingMoreHistory={loadingMore}
              onLoadMoreHistory={isCandlestick ? (oldest) => void loadMoreHistory(oldest) : undefined}
              visibleSpanRequest={visibleSpanRequest}
            />
          </div>
        )}
      </Modal>
    </>
  )
}

function ChartVisual({
  chart,
  data,
  forceTable = false,
  resetTrigger = 0,
  onHoverRow,
  hasMoreHistory = false,
  loadingMoreHistory = false,
  onLoadMoreHistory,
  visibleSpanRequest = null,
}: {
  chart: Chart
  data: ChartData
  forceTable?: boolean
  resetTrigger?: number
  onHoverRow?: (row: ChartData['rows'][number] | null) => void
  hasMoreHistory?: boolean
  loadingMoreHistory?: boolean
  onLoadMoreHistory?: (oldestTime: string) => void
  visibleSpanRequest?: VisibleSpanRequest | null
}) {
  if (!forceTable && chart.chart_type === 'pivot_table' && data.pivot) return <CrossTab pivot={data.pivot} />
  if (forceTable || chart.chart_type === 'table' || chart.chart_type === 'pivot_table') {
    return (
      <Table
        size="small"
        rowKey={(_, index) => String(index)}
        scroll={{ x: 'max-content', y: 350 }}
        pagination={false}
        dataSource={data.rows}
        columns={data.columns.map((field) => ({ title: field, dataIndex: field, key: field, ellipsis: true }))}
      />
    )
  }
  if (chart.chart_type === 'number') {
    return (
      <div className="analytics-number">
        <strong>{formatNumber(data.points[0]?.value ?? 0)}</strong>
        <span>{chart.metric ?? '条记录'}</span>
      </div>
    )
  }
  return (
    <Suspense fallback={<Skeleton active paragraph={{ rows: 4 }} title={false} />}>
      <EChartRenderer
        chart={chart}
        data={data}
        className="analytics-chart__echart"
        resetTrigger={resetTrigger}
        onHoverRow={onHoverRow}
        hasMoreHistory={hasMoreHistory}
        loadingMoreHistory={loadingMoreHistory}
        onLoadMoreHistory={onLoadMoreHistory}
        visibleSpanRequest={visibleSpanRequest}
      />
    </Suspense>
  )
}
