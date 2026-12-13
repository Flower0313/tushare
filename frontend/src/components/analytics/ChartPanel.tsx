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
import { chartColumns } from './chartLayout'
import { CrossTab } from './CrossTab'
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
  const [viewMode, setViewMode] = useState<'visual' | 'table'>('visual')
  const [resetTrigger, setResetTrigger] = useState(0)
  const [fullscreenOpen, setFullscreenOpen] = useState(false)
  const [hoveredRow, setHoveredRow] = useState<ChartData['rows'][number] | null>(null)
  const requestVersion = useRef(0)
  const activeRequest = useRef<AbortController | null>(null)
  const filtersKey = JSON.stringify(globalFilters)
  const controlsKey = JSON.stringify(controlValues)

  const reload = useCallback(async () => {
    activeRequest.current?.abort()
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
      const result =
        filters.length || Object.keys(controls).length
          ? await queryChart(chart.id, { global_filters: filters, control_values: controls }, controller.signal)
          : await readChartData(chart.id, controller.signal)
      if (!controller.signal.aborted && version === requestVersion.current) setData(result)
    } catch {
      if (!controller.signal.aborted && version === requestVersion.current) setError(true)
    } finally {
      if (!controller.signal.aborted && version === requestVersion.current) setLoading(false)
    }
  }, [chart.id, filtersKey, controlsKey, blocked])

  useEffect(() => {
    void reload()
    return () => {
      activeRequest.current?.abort()
      requestVersion.current += 1
    }
  }, [reload])

  const isEChart = !['table', 'pivot_table', 'number'].includes(chart.chart_type)
  const hasData = Boolean(data && (data.points.length || data.rows.length))

  // Compute live OHLCV readout bar for candlestick charts (defaults to latest bar, updates on hover).
  const ohlcv = useMemo(() => {
    if (chart.chart_type !== 'candlestick' || chart.config?.chart_type !== 'candlestick' || !data?.rows.length) {
      return null
    }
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
    return {
      time: String(row[cfg.time_field] ?? ''),
      open,
      high,
      low,
      close,
      vol,
      pct,
      isRise: Number.isFinite(open) && Number.isFinite(close) ? close >= open : true,
    }
  }, [chart.chart_type, chart.config, data, hoveredRow])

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
            <span>{chart.chart_type === 'table' ? '数据明细' : chart.metric ?? chart.chart_type}</span>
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
                    <Tooltip title="重置缩放">
                      <Button
                        size="small"
                        type="text"
                        aria-label="重置缩放"
                        icon={<UndoOutlined />}
                        onClick={() => setResetTrigger((n) => n + 1)}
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
          <div className="analytics-chart__ohlcv" aria-label="K 线实时行情读数">
            <span>{ohlcv.time}</span>
            <span>开<b>{formatNumber(ohlcv.open)}</b></span>
            <span>高<b>{formatNumber(ohlcv.high)}</b></span>
            <span>低<b>{formatNumber(ohlcv.low)}</b></span>
            <span>
              收<b className={ohlcv.isRise ? 'is-rise' : 'is-fall'}>{formatNumber(ohlcv.close)}</b>
            </span>
            {ohlcv.pct !== null && (
              <span className={ohlcv.isRise ? 'is-rise' : 'is-fall'}>
                {ohlcv.pct >= 0 ? '+' : ''}
                {ohlcv.pct.toFixed(2)}%
              </span>
            )}
            {ohlcv.vol !== null && Number.isFinite(ohlcv.vol) && (
              <span>量<b>{formatNumber(ohlcv.vol)}</b></span>
            )}
          </div>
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
                onHoverRow={chart.chart_type === 'candlestick' ? setHoveredRow : undefined}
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
        {data?.truncated && !loading && <footer className="analytics-chart__note">结果已截断；请缩小筛选范围。</footer>}
      </section>

      <Modal
        open={fullscreenOpen}
        title={chart.title}
        footer={null}
        width="min(1200px, 94vw)"
        destroyOnHidden
        onCancel={() => setFullscreenOpen(false)}
      >
        {data && (
          <div style={{ height: 'min(72vh, 640px)', display: 'flex', flexDirection: 'column' }}>
            <ChartVisual chart={chart} data={data} forceTable={viewMode === 'table'} resetTrigger={resetTrigger} />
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
}: {
  chart: Chart
  data: ChartData
  forceTable?: boolean
  resetTrigger?: number
  onHoverRow?: (row: ChartData['rows'][number] | null) => void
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
      />
    </Suspense>
  )
}
