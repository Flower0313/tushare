import { Button, Drawer, Select, Skeleton, Space, Spin, Table } from 'antd'
import type { ColumnsType, TablePaginationConfig } from 'antd/es/table'
import { useMemo } from 'react'
import { isUnauthorized } from '../../api/client'
import { ExecutionDetail } from '../../components/ExecutionDetail'
import { CopyCode } from '../../components/ui/CopyCode'
import { EmptyState } from '../../components/ui/EmptyState'
import { StatePanel } from '../../components/ui/StatePanel'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { progressLabel } from '../../locales/zh-CN'
import type { ExecutionRecord } from '../../types/metadata'
import { formatDateTime, formatDuration, formatNumber } from '../../utils/formatters'
import type { ExecutionHistoryController } from './useExecutionHistory'

const statuses = ['PENDING', 'RUNNING', 'CANCEL_REQUESTED', 'SUCCESS', 'FAILED', 'PARTIAL', 'CANCELLED', 'STALE', 'RECOVERING']

export function ExecutionFilters({ model }: { model: ExecutionHistoryController }) {
  return <section className="filter-panel"><Space wrap className="filter-controls">
    <Select
      allowClear
      showSearch
      loading={model.apisLoading}
      placeholder="选择接口"
      value={model.query.apiName || undefined}
      className="execution-api-filter"
      optionFilterProp="label"
      options={model.apis.map((api) => ({ value: api.api_name, label: `${api.api_title} · ${api.api_name}` }))}
      onChange={(apiName = '') => model.setQuery((current) => ({ ...current, page: 1, apiName }))}
    />
    <Select allowClear placeholder="状态" value={model.query.status || undefined} className="filter-select" options={statuses.map((value) => ({ value, label: <StatusBadge value={value} /> }))} onChange={(status = '') => model.setQuery((current) => ({ ...current, page: 1, status }))} />
    <Select value={model.query.includeSystem ? 'all' : 'user'} className="filter-select" options={[{ value: 'user', label: '隐藏系统任务' }, { value: 'all', label: '显示系统任务' }]} onChange={(value) => model.setQuery((current) => ({ ...current, page: 1, includeSystem: value === 'all' }))} />
    <Select value={model.query.sortOrder} className="filter-select" options={[{ value: 'desc', label: '时间降序' }, { value: 'asc', label: '时间升序' }]} onChange={(sortOrder) => model.setQuery((current) => ({ ...current, page: 1, sortOrder }))} />
  </Space></section>
}

export function ExecutionTable({ model }: { model: ExecutionHistoryController }) {
  const apiTitles = useMemo(
    () => new Map(model.apis.map((api) => [api.api_name, api.api_title])),
    [model.apis],
  )
  const columns: ColumnsType<ExecutionRecord> = [
    // Name and status come first: on a 390px screen those two plus the row action are
    // what a person actually needs; timestamps and volumes follow the horizontal scroll.
    { title: '接口名称', dataIndex: 'api_name', width: 150, ellipsis: true, render: (apiName: string) => apiTitles.get(apiName) ?? '—' },
    { title: '状态', dataIndex: 'status', width: 108, render: (status: ExecutionRecord['status']) => <StatusBadge value={status} /> },
    { title: '开始时间', dataIndex: 'started_at', width: 174, render: (value: string | null, row) => formatDateTime(value ?? row.queued_at) },
    { title: 'API', key: 'identifier', dataIndex: 'api_name', width: 144, ellipsis: true, responsive: ['md'], render: (apiName: string) => <code className="api-identifier">{apiName}</code> },
    { title: '模式', dataIndex: 'write_mode', responsive: ['lg'] },
    { title: '页数', dataIndex: 'pages_completed', align: 'right', responsive: ['lg'] },
    { title: '进度', dataIndex: 'progress_message', render: (value) => { const label = progressLabel(value); return <span className="execution-progress" title={label}>{label}</span> } },
    { title: '收到', dataIndex: 'rows_received', align: 'right', responsive: ['xl'], render: formatNumber },
    { title: '写入', dataIndex: 'rows_written', align: 'right', responsive: ['xl'], render: formatNumber },
    { title: '耗时', dataIndex: 'duration_ms', align: 'right', responsive: ['md'], render: formatDuration },
    { title: '操作', fixed: 'right', width: 92, render: (_: unknown, row) => <Button type="link" loading={model.detailLoadingId === row.execution_id} onClick={() => void model.openDetail(row.execution_id)}>详情</Button> },
  ]
  function changePage(pagination: TablePaginationConfig) {
    model.setQuery((current) => ({ ...current, page: pagination.current ?? 1, pageSize: pagination.pageSize ?? 20 }))
  }
  if (model.error) {
    return <StatePanel
      tone={isUnauthorized(model.error) ? 'auth' : 'error'}
      title={isUnauthorized(model.error) ? '需要操作员认证' : '加载执行历史失败'}
      description={isUnauthorized(model.error)
        ? '当前浏览器没有有效的访问凭据，请通过带 Basic 认证的入口访问控制台后重试。'
        : '暂时无法获取执行记录，已提交的任务不受影响。'}
      detail={isUnauthorized(model.error) ? null : '请稍后重试，或在系统状态页确认后端服务是否在线。'}
      onRetry={() => void model.reload()}
    />
  }
  return <section className="table-panel">
    <div className="table-panel__meta" role="status" aria-live="polite">
      <span>{model.refreshing ? '正在刷新…' : model.updatedAt ? `更新于 ${model.updatedAt.toLocaleTimeString('zh-CN', { hour12: false })}` : '尚未加载'}</span>
      {model.refreshError && <span className="table-panel__meta-error">刷新失败，正在显示上次结果</span>}
    </div>
    <Table<ExecutionRecord> rowKey="execution_id" loading={model.loading} columns={columns} dataSource={model.data?.items ?? []} locale={{
      emptyText: <EmptyState title="没有匹配的执行记录" description="换一个接口或状态筛选条件，或先去任务中心提交一次同步。" />,
    }} pagination={{ current: model.data?.page ?? model.query.page, pageSize: model.data?.page_size ?? model.query.pageSize, total: model.data?.total ?? 0, showSizeChanger: true, pageSizeOptions: [10, 20, 50, 100], showTotal: (total) => `共 ${total} 条` }} onChange={changePage} scroll={{ x: 1220 }} /></section>
}

export function ExecutionDetailDrawer({ model }: { model: ExecutionHistoryController }) {
  const detail = model.detail
  const pending = model.detailLoadingId !== null
  return <Drawer
    open={detail !== null || pending}
    width="min(57.5rem, 100vw)"
    title={detail
      ? <div className="drawer-title"><span>执行详情</span><CopyCode value={detail.api_name} /><CopyCode value={detail.execution_id} title="复制执行 ID" /><StatusBadge value={detail.status} /></div>
      : <div className="drawer-title"><span>执行详情</span><code>{model.detailLoadingId ?? ''}</code><Spin size="small" /></div>}
    className="execution-detail-drawer"
    onClose={model.closeDetail}
    extra={detail ? <Space wrap>
      {['PENDING', 'RUNNING'].includes(detail.status) && <Button danger loading={model.controlling} onClick={() => void model.cancel()}>取消执行</Button>}
      {detail.status === 'STALE' && <Button loading={model.controlling} onClick={() => void model.handleStale('requeue')}>重新排队</Button>}
      {detail.status === 'STALE' && <Button danger loading={model.controlling} onClick={() => void model.handleStale('fail')}>标记失败</Button>}
      {detail.chunks.some((chunk) => chunk.status === 'FAILED') && <Button loading={model.controlling} onClick={() => void model.retryChunks()}>重试失败分片</Button>}
      <Button type="primary" loading={model.rerunning} onClick={() => void model.rerun()}>重新执行</Button>
    </Space> : null}
  >
    {detail ? <ExecutionDetail execution={detail} /> : <Skeleton active paragraph={{ rows: 8 }} />}
  </Drawer>
}
