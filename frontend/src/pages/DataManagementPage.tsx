import { Tabs } from 'antd'
import { PageHeader } from '../components/ui/PageHeader'
import { DataOperationsPanel, ValidationPanel } from '../features/data-management/DataRecordsPanels'
import { ApiDataSelector, DataBrowser, DeletePreviewDialog, LifecyclePanel } from '../features/data-management/DataWorkspace'
import { useDataManagement } from '../features/data-management/useDataManagement'

const tabs = [
  { key: 'browse', label: '数据浏览' },
  { key: 'lifecycle', label: '删除与范围重刷' },
  { key: 'operations', label: '操作历史' },
  { key: 'validation', label: '接口验收状态' },
]

// The masthead follows the active tab so the title always matches the breadcrumb.
const headings: Record<string, { title: string; description: string }> = {
  browse: { title: '数据浏览与维护', description: '按接口与时间范围安全查询已落库的数据。' },
  lifecycle: { title: '删除与范围重刷', description: '先预览影响范围，再按接口与区间重刷数据。' },
  operations: { title: '数据操作历史', description: '全部删除与范围重刷操作的审计记录。' },
  validation: { title: '接口验收状态', description: '按接口查看最近一次验收结果与覆盖情况。' },
}

export function DataManagementPage() {
  const model = useDataManagement()
  const usesApiData = model.activeView === 'browse' || model.activeView === 'lifecycle'
  const heading = headings[model.activeView] ?? headings.browse

  return <div className="page data-management-page">
    <PageHeader title={heading.title} description={heading.description} />
    <Tabs className="workspace-tabs" activeKey={model.activeView} onChange={model.changeView} items={tabs} />
    {usesApiData && <ApiDataSelector model={model} />}
    {model.activeView === 'browse' && <DataBrowser model={model} />}
    {model.activeView === 'lifecycle' && <LifecyclePanel model={model} />}
    {model.activeView === 'operations' && <DataOperationsPanel model={model} />}
    {model.activeView === 'validation' && <ValidationPanel model={model} />}
    <DeletePreviewDialog model={model} />
  </div>
}
