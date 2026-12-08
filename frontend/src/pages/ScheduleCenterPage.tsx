import { PlusOutlined } from '@ant-design/icons'
import { Alert, Button } from 'antd'
import { useEffect, useRef } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../components/ui/PageHeader'
import { ScheduleEditorDrawer } from '../features/schedules/ScheduleEditorDrawer'
import { ScheduleRunHistory } from '../features/schedules/ScheduleRunHistory'
import { ScheduleTable } from '../features/schedules/ScheduleTable'
import { useScheduleCenter } from '../features/schedules/useScheduleCenter'

export function ScheduleCenterPage() {
  const center = useScheduleCenter()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const opened = useRef(false)

  // The command palette can deep-link straight into a new task: /tasks?new=1
  useEffect(() => {
    if (opened.current || params.get('new') !== '1') return
    opened.current = true
    center.openCreate()
    const next = new URLSearchParams(params)
    next.delete('new')
    setParams(next, { replace: true })
  }, [center, params, setParams])

  return <div className="schedule-center page-enter">
    <PageHeader
      title="任务中心"
      description="按交易日或 Cron 规则安全提交 PostgreSQL 后台同步任务。"
      actions={<Button type="primary" icon={<PlusOutlined />} onClick={center.openCreate}>新建任务</Button>}
    />
    <ScheduleTable center={center} />
    {center.lastRunExecutionId && <Alert
      className="schedule-run-notice"
      type="success"
      showIcon
      closable
      onClose={center.dismissLastRun}
      message={<span>任务已提交：<code>{center.lastRunExecutionId}</code></span>}
      action={<Button size="small" type="link" onClick={() => navigate(`/history?execution=${encodeURIComponent(center.lastRunExecutionId as string)}`)}>查看执行</Button>}
    />}
    <ScheduleEditorDrawer center={center} />
    <ScheduleRunHistory center={center} />
  </div>
}
