import { Button, Input, Select, Space, Table, message } from 'antd'
import { useEffect, useMemo, useState } from 'react'
import { isUnauthorized } from '../api/client'
import { listApis } from '../api/metadata'
import { listValidationResults, runValidations, type ValidationRecord } from '../api/operations'
import { EmptyState } from '../components/ui/EmptyState'
import { MetricCard } from '../components/ui/MetricCard'
import { PageHeader } from '../components/ui/PageHeader'
import { StatePanel } from '../components/ui/StatePanel'
import { StatusBadge } from '../components/ui/StatusBadge'
import { statusLabel } from '../locales/zh-CN'
import type { ApiMetadataSummary } from '../types/metadata'
import { formatDateTime } from '../utils/formatters'

export function ValidationMatrixPage() {
  const [apis, setApis] = useState<ApiMetadataSummary[]>([])
  const [results, setResults] = useState<ValidationRecord[]>([])
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<string>()
  const [status, setStatus] = useState<string>()
  const [loading, setLoading] = useState(true)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<Error | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    Promise.all([listApis(controller.signal), listValidationResults(1, 100)])
      .then(([apiItems, validationItems]) => { setApis(apiItems); setResults(validationItems.items) })
      .catch((reason: unknown) => { if (!controller.signal.aborted) setError(reason as Error) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [reloadKey])

  const latest = useMemo(() => {
    const map = new Map<string, ValidationRecord>()
    results.forEach((item) => { if (!map.has(item.api_name)) map.set(item.api_name, item) })
    return map
  }, [results])
  const rows = apis.filter((api) => {
    const text = `${api.api_name} ${api.api_title}`.toLowerCase()
    return (!search || text.includes(search.toLowerCase())) && (!category || api.subcategory === category) && (!status || api.validation_status === status)
  })
  const verifiedApis = apis.filter((api) => ['VERIFIED', 'PRODUCTION'].includes(api.maturity))
  const coverage = {
    total: verifiedApis.length,
    production: verifiedApis.filter((api) => api.validation_status === 'PRODUCTION_VALIDATED').length,
    partial: verifiedApis.filter((api) => api.validation_status === 'REAL_DATA_PARTIAL').length,
    pending: verifiedApis.filter((api) => api.validation_status === 'METADATA_VERIFIED').length,
  }
  const byCategory = [...new Set(verifiedApis.map((api) => api.subcategory))].map((name) => ({
    name,
    total: verifiedApis.filter((api) => api.subcategory === name).length,
    completed: verifiedApis.filter((api) => api.subcategory === name && api.validation_status === 'PRODUCTION_VALIDATED').length,
  }))

  async function validateVisible() {
    setRunning(true)
    try {
      const response = await runValidations(rows.slice(0, 100).map((item) => item.api_name))
      message.success(`已提交 ${response.submitted} 个验收场景`)
      setResults((await listValidationResults(1, 100)).items)
    } finally { setRunning(false) }
  }

  // A failed load owns the page: no table skeleton survives underneath the message.
  if (error) {
    return <div className="page page-enter validation-page">
      <PageHeader title="接口验收" description="区分元数据可用、真实数据覆盖与生产验收。" />
      <StatePanel
        tone={isUnauthorized(error) ? 'auth' : 'error'}
        title={isUnauthorized(error) ? '需要操作员认证' : '验收数据加载失败'}
        description={isUnauthorized(error)
          ? '当前浏览器没有有效的访问凭据，请通过带 Basic 认证的入口访问控制台后重试。'
          : '暂时无法读取接口与验收结果，数据没有变化，重试即可。'}
        detail={isUnauthorized(error) ? null : error.message}
        onRetry={() => setReloadKey((value) => value + 1)}
      />
    </div>
  }

  return <div className="page page-enter validation-page">
    <PageHeader title="接口验收" description="区分元数据可用、真实数据覆盖与生产验收。" actions={<Button type="primary" loading={running} onClick={() => void validateVisible()}>验收当前筛选接口</Button>} />
    <section className="validation-coverage" aria-label="验收覆盖率">
      <MetricCard label="已验证接口总数" value={coverage.total} />
      <MetricCard label="生产验收完成" value={coverage.production} />
      <MetricCard label="部分验收" value={coverage.partial} />
      <MetricCard label="尚未验收" value={coverage.pending} />
      {byCategory.length > 0 && <div className="validation-coverage__categories">
        {byCategory.map((item) => <span key={item.name}>{item.name} <strong>{item.completed}/{item.total}</strong></span>)}
      </div>}
    </section>
    <Space wrap className="resource-filters">
      <Input.Search allowClear placeholder="搜索接口或中文名称" value={search} onChange={(event) => setSearch(event.target.value)} />
      <Select allowClear placeholder="分类" value={category} options={[...new Set(apis.map((api) => api.subcategory))].map((value) => ({ value }))} onChange={setCategory} />
      <Select allowClear placeholder="验收状态" value={status} options={['METADATA_VERIFIED', 'REAL_DATA_PARTIAL', 'PRODUCTION_VALIDATED'].map((value) => ({ value, label: statusLabel(value) }))} onChange={setStatus} />
    </Space>
    <Table rowKey="api_name" loading={loading} dataSource={rows} pagination={{ pageSize: 20, showSizeChanger: true }} locale={{
      emptyText: <EmptyState title="没有符合条件的接口" description="调整搜索关键词或筛选条件后再试。" />,
    }} columns={[
      { title: '接口', render: (_, row: ApiMetadataSummary) => <div><strong>{row.api_title}</strong><code className="cell-secondary">{row.api_name}</code></div> },
      { title: '分类', dataIndex: 'subcategory' },
      { title: '元数据', dataIndex: 'metadata_review', render: (value: string) => <StatusBadge value={value} /> },
      { title: '自然键', render: (_, row: ApiMetadataSummary) => <StatusBadge value={row.status === 'ACTIVE' ? 'VERIFIED' : row.status} /> },
      { title: '抓取边界', render: (_, row: ApiMetadataSummary) => <StatusBadge value={row.maturity === 'PRODUCTION' ? 'VERIFIED' : 'NEEDS_REVIEW'} /> },
      { title: '真实数据', render: (_, row: ApiMetadataSummary) => <StatusBadge value={latest.get(row.api_name)?.status ?? 'PENDING'} /> },
      { title: '生产级', dataIndex: 'validation_status', render: (value: string) => <StatusBadge value={value} /> },
      { title: '最近验收', render: (_, row: ApiMetadataSummary) => formatDateTime(latest.get(row.api_name)?.validated_at) },
    ]} />
  </div>
}
