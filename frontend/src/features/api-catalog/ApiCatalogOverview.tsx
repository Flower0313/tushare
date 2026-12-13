import { CoreApis } from './CoreApis'
import { ApiNavigation } from '../../components/ApiNavigation'
import type { ApiMetadataSummary } from '../../types/metadata'

interface Props {
  apis: ApiMetadataSummary[] | null
  loading: boolean
  error: Error | null
}

export function ApiCatalogOverview({ apis, loading, error }: Props) {
  return <div className="catalog-page page-enter">
    <header className="catalog-page__heading">
      <div><h1>接口目录</h1><p>选择接口，查看字段、预览数据或发起同步。</p></div>
      <div className="catalog-page__metric"><strong>{apis?.length ?? '—'}</strong><span>已注册接口</span></div>
    </header>
    {!error && <CoreApis />}
    <ApiNavigation apis={apis} loading={loading} error={error} />
  </div>
}
