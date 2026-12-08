import { Skeleton } from 'antd'
import { useParams } from 'react-router-dom'
import { useState } from 'react'
import { isUnauthorized } from '../api/client'
import { getApiMetadata, listApis } from '../api/metadata'
import { EmptyState } from '../components/ui/EmptyState'
import { StatePanel } from '../components/ui/StatePanel'
import { ApiCatalogOverview } from '../features/api-catalog/ApiCatalogOverview'
import { ApiDetailDocument } from '../features/api-catalog/ApiDetailDocument'
import { useAsyncData } from '../hooks/useAsyncData'

export function ApiCatalogPage() {
  const { apiName } = useParams()
  const [metadataVersion, setMetadataVersion] = useState(0)
  const apiListState = useAsyncData((signal) => listApis(signal), [])
  const detailState = useAsyncData(
    (signal) => (apiName ? getApiMetadata(apiName, signal) : Promise.resolve(null)),
    [apiName, metadataVersion],
  )

  if (!apiName) {
    return <ApiCatalogOverview apis={apiListState.data} loading={apiListState.loading} error={apiListState.error} />
  }

  return <div className="api-detail page-enter">
    {detailState.loading && <div className="detail-loading"><Skeleton active paragraph={{ rows: 12 }} /></div>}
    {detailState.error && <StatePanel
      tone={isUnauthorized(detailState.error) ? 'auth' : 'error'}
      title={isUnauthorized(detailState.error) ? '需要操作员认证' : '接口详情加载失败'}
      description={isUnauthorized(detailState.error)
        ? '当前浏览器没有有效的访问凭据，请通过带 Basic 认证的入口访问控制台。'
        : '这个接口的元数据暂时无法读取，返回目录或稍后重试。'}
      detail={isUnauthorized(detailState.error) ? null : detailState.error.message}
      onRetry={() => setMetadataVersion((value) => value + 1)}
    />}
    {!detailState.loading && !detailState.error && !detailState.data && <EmptyState title="请选择一个接口" description="从左侧目录选择接口后，这里会显示参数、字段与运行记录。" />}
    {detailState.data && <ApiDetailDocument detail={detailState.data} onMetadataChanged={() => setMetadataVersion((value) => value + 1)} />}
  </div>
}
