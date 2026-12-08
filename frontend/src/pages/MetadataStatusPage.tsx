import { Input, Select, Space, Table } from 'antd'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { isUnauthorized } from '../api/client'
import { listApis } from '../api/metadata'
import { EmptyState } from '../components/ui/EmptyState'
import { PageHeader } from '../components/ui/PageHeader'
import { StatePanel } from '../components/ui/StatePanel'
import { StatusBadge } from '../components/ui/StatusBadge'
import type { ApiMetadataSummary } from '../types/metadata'

export function MetadataStatusPage() {
  const [apis, setApis] = useState<ApiMetadataSummary[]>([])
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<string>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    listApis(controller.signal)
      .then(setApis)
      .catch((reason: unknown) => { if (!controller.signal.aborted) setError(reason as Error) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [reloadKey])

  const rows = apis.filter((api) => (!search || `${api.api_name} ${api.api_title}`.toLowerCase().includes(search.toLowerCase())) && (!status || api.status === status))

  return <div className="page page-enter metadata-page">
    <PageHeader title="元数据状态" description="查看导入、审查、成熟度与生产验收状态。" />
    {error ? <StatePanel
      tone={isUnauthorized(error) ? 'auth' : 'error'}
      title={isUnauthorized(error) ? '需要操作员认证' : '元数据加载失败'}
      description={isUnauthorized(error)
        ? '当前浏览器没有有效的访问凭据，请通过带 Basic 认证的入口访问控制台后重试。'
        : '暂时无法读取接口元数据，重试即可。'}
      detail={isUnauthorized(error) ? null : error.message}
      onRetry={() => setReloadKey((value) => value + 1)}
    /> : <>
      <Space wrap className="resource-filters">
        <Input.Search allowClear placeholder="搜索元数据" onChange={(event) => setSearch(event.target.value)} />
        <Select allowClear placeholder="状态" options={['ACTIVE', 'NEEDS_REVIEW', 'INVALID', 'UNSUPPORTED', 'DEPRECATED'].map((value) => ({ value, label: <StatusBadge value={value} /> }))} onChange={setStatus} />
      </Space>
      <Table rowKey="api_name" loading={loading} dataSource={rows} pagination={{ pageSize: 20 }} locale={{
        emptyText: <EmptyState title="没有符合条件的接口" description="调整搜索关键词或状态筛选后再试。" />,
      }} columns={[
        { title: '接口', render: (_, row: ApiMetadataSummary) => <Link to={`/apis/${row.api_name}`}><strong>{row.api_title}</strong><code className="cell-secondary">{row.api_name}</code></Link> },
        { title: '分类', dataIndex: 'subcategory' },
        { title: '接口状态', dataIndex: 'status', render: (value: string) => <StatusBadge value={value} /> },
        { title: '审查', dataIndex: 'metadata_review', render: (value: string) => <StatusBadge value={value} /> },
        { title: '成熟度', dataIndex: 'maturity', render: (value: string) => <StatusBadge value={value} /> },
        { title: '生产验收', dataIndex: 'validation_status', render: (value: string) => <StatusBadge value={value} /> },
      ]} />
    </>}
  </div>
}
