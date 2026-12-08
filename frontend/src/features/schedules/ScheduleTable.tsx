import { DeleteOutlined, EditOutlined, HistoryOutlined, MoreOutlined, PauseCircleOutlined, PlayCircleOutlined, PlusOutlined } from '@ant-design/icons'
import { Button, Dropdown, Grid, Popconfirm, Table, Tabs, Tooltip } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { dynamicParameterLabel, progressLabel, sourceLabel } from '../../locales/zh-CN'
import type { ExecutionRecord } from '../../types/metadata'
import type { DynamicValue, ScheduleParamValue, ScheduleRecord } from '../../types/schedule'
import { formatDateTime, formatNumber } from '../../utils/formatters'
import { EmptyState } from '../../components/ui/EmptyState'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { isDynamic } from './scheduleForm'
import type { ScheduleCenterController } from './useScheduleCenter'

export function ScheduleTable({ center }: { center: ScheduleCenterController }) {
  const screens = Grid.useBreakpoint()
  // Below md the action bar lives on a 390px screen: keep run/delete visible and fold
  // the low-frequency actions into one menu so the column stops eating the viewport.
  // `useBreakpoint` returns {} on the first paint; treat unknown as the desktop layout
  // so a wide screen never flashes the compact action bar.
  const compact = screens.md === false
  const scheduleColumns: ColumnsType<ScheduleRecord> = [
    { title: '任务名称', dataIndex: 'name', width: 168, render: (value, row) => <div><strong>{value}</strong><code className="schedule-api">{row.job_type === 'SQL_TRANSFORM' ? `${row.target_schema}.${row.target_table}` : row.api_name}</code></div> },
    { title: '调度规则', width: 100, render: (_, row) => <><code>{row.cron_expression}</code><small className="cell-secondary">{row.timezone}</small></> },
    { title: '参数 / SQL', dataIndex: 'params', ellipsis: true, render: (value, row) => <code>{row.job_type === 'SQL_TRANSFORM' ? summarizeSql(row.sql_text) : summarizeParams(value)}</code> },
    { title: '状态', width: 68, render: (_, row) => <StatusBadge value={row.enabled ? 'ENABLED' : 'PAUSED'} /> },
    { title: '上次运行', dataIndex: 'last_scheduled_at', width: 112, render: formatDateTime },
    { title: '下次运行', dataIndex: 'next_run_at', width: 112, render: formatDateTime },
    {
      title: '操作', width: compact ? 124 : 256, align: 'right', fixed: 'right',
      render: (_, row) => compact
        ? <div className="schedule-row-actions">
          <Tooltip title="立即执行"><Button className="schedule-icon-action" aria-label="立即执行" type="text" icon={<PlayCircleOutlined />} loading={center.runningId === row.id} onClick={() => void center.runNow(row.id)} /></Tooltip>
          <ScheduleDeleteAction onConfirm={() => void center.remove(row.id)} />
          <Dropdown
            trigger={['click']}
            menu={{
              items: [
                { key: 'edit', icon: <EditOutlined />, label: '编辑任务' },
                { key: 'toggle', icon: row.enabled ? <PauseCircleOutlined /> : <PlayCircleOutlined />, label: row.enabled ? '暂停任务' : '启用任务' },
                { key: 'history', icon: <HistoryOutlined />, label: '查看触发历史' },
              ],
              onClick: ({ key }) => {
                if (key === 'edit') void center.openEdit(row)
                else if (key === 'toggle') void center.toggle(row)
                else void center.openHistory(row.id)
              },
            }}
          >
            <Button className="schedule-icon-action" aria-label="更多操作" type="text" icon={<MoreOutlined />} />
          </Dropdown>
        </div>
        : <div className="schedule-row-actions">
          <Button type="text" icon={<PlayCircleOutlined />} loading={center.runningId === row.id} onClick={() => void center.runNow(row.id)}>立即执行</Button>
          <Tooltip title="编辑任务"><Button className="schedule-icon-action" aria-label="编辑任务" type="text" icon={<EditOutlined />} onClick={() => void center.openEdit(row)} /></Tooltip>
          <Tooltip title={row.enabled ? '暂停任务' : '启用任务'}><Button className="schedule-icon-action schedule-toggle-action" aria-label={row.enabled ? '暂停任务' : '启用任务'} type="text" icon={row.enabled ? <PauseCircleOutlined /> : <PlayCircleOutlined />} loading={center.togglingId === row.id} onClick={() => void center.toggle(row)} /></Tooltip>
          <Tooltip title="查看触发历史"><Button className="schedule-icon-action" aria-label="查看触发历史" type="text" icon={<HistoryOutlined />} onClick={() => void center.openHistory(row.id)} /></Tooltip>
          <ScheduleDeleteAction onConfirm={() => void center.remove(row.id)} />
        </div>,
    },
  ]
  const executionColumns: ColumnsType<ExecutionRecord> = [
    { title: '接口', dataIndex: 'api_name' },
    { title: '来源', dataIndex: 'source', render: sourceLabel },
    { title: '状态', dataIndex: 'status', render: (value) => <StatusBadge value={value} /> },
    { title: '进度', dataIndex: 'progress_message', render: progressLabel },
    { title: '写入', dataIndex: 'rows_written', render: formatNumber },
    { title: '排队时间', dataIndex: 'queued_at', render: formatDateTime },
  ]
  return <Tabs items={[
    { key: 'schedules', label: `定时任务 ${center.items.length}`, children: <Table className="schedule-table" rowKey="id" loading={center.loading} columns={scheduleColumns} dataSource={center.items} tableLayout="fixed" scroll={{ x: 960 }} locale={{ emptyText: <EmptyState title="还没有定时任务" description="新建任务后，可按交易日或 Cron 规则自动同步数据。" action={<Button type="primary" icon={<PlusOutlined />} onClick={center.openCreate}>新建任务</Button>} /> }} /> },
    { key: 'running', label: '运行中', children: <Table rowKey="execution_id" columns={executionColumns} dataSource={center.executions.filter((item) => ['PENDING', 'RUNNING'].includes(item.status))} scroll={{ x: 900 }} locale={{ emptyText: <EmptyState title="当前没有运行中的任务" description="提交同步后会在这里实时显示进度。" /> }} /> },
    { key: 'recent', label: '最近执行', children: <Table rowKey="execution_id" columns={executionColumns} dataSource={center.executions} scroll={{ x: 900 }} locale={{ emptyText: <EmptyState title="还没有执行记录" description="任务触发或手动执行后会出现在这里。" /> }} /> },
  ]} />
}

export function ScheduleDeleteAction({ onConfirm }: { onConfirm: () => void }) {
  return (
    <Popconfirm title="删除任务？历史执行不会删除。" onConfirm={onConfirm}>
      <Button className="schedule-icon-action" aria-label="删除任务" type="text" danger icon={<DeleteOutlined />} />
    </Popconfirm>
  )
}

function summarizeParams(value: Record<string, ScheduleParamValue>) {
  return Object.entries(value).map(([key, item]) => `${key}=${isDynamic(item) ? dynamicParameterLabel((item as DynamicValue).$dynamic) : item}`).join(', ')
}

function summarizeSql(value?: string | null) {
  return (value ?? '').replace(/\s+/g, ' ').trim()
}
