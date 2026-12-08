import { Button, Skeleton } from 'antd'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { isUnauthorized } from '../api/client'
import { getScheduleDashboard } from '../api/schedules'
import { getSystemHealth, getTradeCalendarStatus, type SystemHealth, type TradeCalendarStatus } from '../api/system'
import type { ScheduleDashboard } from '../types/schedule'
import { PageHeader } from '../components/ui/PageHeader'
import { SectionHeader } from '../components/ui/SectionHeader'
import { StatePanel } from '../components/ui/StatePanel'
import { StatusBadge } from '../components/ui/StatusBadge'
import { formatDateTime, formatNumber } from '../utils/formatters'

export function OverviewPage() {
  const navigate = useNavigate()
  const [data, setData] = useState<ScheduleDashboard | null>(null)
  const [error, setError] = useState<Error | null>(null)
  const [calendar, setCalendar] = useState<TradeCalendarStatus | null>(null)
  const [health, setHealth] = useState<SystemHealth | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setError(null)
    getScheduleDashboard(controller.signal)
      .then(setData)
      .catch((reason: unknown) => { if (!controller.signal.aborted) setError(reason as Error) })
    // Calendar and upstream health are supporting context; their absence must not
    // blank the page, so they degrade to their own inline notice.
    getTradeCalendarStatus(controller.signal).then(setCalendar).catch(() => setCalendar(null))
    getSystemHealth(controller.signal).then(setHealth).catch(() => setHealth(null))
    return () => controller.abort()
  }, [reloadKey])

  if (error) {
    return <div className="schedule-center page-enter">
      <PageHeader title="概览" description="查看今日调度、数据采集与本地交易日历状态。" />
      <StatePanel
        tone={isUnauthorized(error) ? 'auth' : 'error'}
        title={isUnauthorized(error) ? '需要操作员认证' : '概览数据加载失败'}
        description={isUnauthorized(error)
          ? '当前浏览器没有有效的访问凭据，请通过带 Basic 认证的入口访问控制台后重试。'
          : '暂时无法读取今日调度统计，重试即可恢复。'}
        detail={isUnauthorized(error) ? null : error.message}
        onRetry={() => setReloadKey((value) => value + 1)}
      />
    </div>
  }

  return <div className="schedule-center page-enter">
    <PageHeader title="概览" description="查看今日调度、数据采集与本地交易日历状态。" />
    {!data ? <Skeleton active paragraph={{ rows: 6 }} /> : <>
      <section className="dashboard-metric-strip" aria-label="今日运行概览">
        {([['今日计划', data.today_planned], ['今日已运行', data.today_run], ['成功', data.success], ['失败', data.failed], ['运行中', data.running], ['删除后同步失败', data.failed_after_delete], ['待生产验收', data.pending_production_validation]] as const).map(([label, value]) => <div className={`dashboard-metric${(label === '失败' || label === '删除后同步失败') && Number(value) > 0 ? ' dashboard-metric--alert' : ''}`} key={String(label)}><span>{label}</span><strong>{formatNumber(Number(value))}</strong></div>)}
      </section>
      <section className="dashboard-table-section">
        <SectionHeader title="最近失败任务" description="按失败时间排序，可直接进入执行详情查看错误与分片" />
        <div className="dashboard-failure-list" role="table" aria-label="最近失败任务">
          <div className="dashboard-failure-list__head" role="row"><span role="columnheader">接口</span><span role="columnheader">状态</span><span role="columnheader">时间</span><span role="columnheader">失败原因</span></div>
          {data.recent_failures.map((item) => <div className="dashboard-failure-list__row" role="row" key={item.execution_id}>
            <code role="cell">{item.api_name}</code>
            <span role="cell"><StatusBadge value={item.status} /></span>
            <time role="cell">{formatDateTime(item.queued_at)}</time>
            <div className="dashboard-failure-list__reason" role="cell">
              <span title={item.error_message ?? undefined}>{item.error_message || '暂无详细信息'}</span>
              <Button type="link" size="small" onClick={() => navigate(`/history?execution=${encodeURIComponent(item.execution_id)}`)}>详情</Button>
            </div>
          </div>)}
          {data.recent_failures.length === 0 && <div className="dashboard-failure-list__empty">最近没有失败任务</div>}
        </div>
      </section>
      <section className="dashboard-status-grid">
        <div className="dashboard-status-panel">
          <SectionHeader title="交易日历" description="本地 PostgreSQL 覆盖范围" />
          {calendar ? <div className="dashboard-status-list">
            <StatusBadge value={calendar.status} />
            <code>{calendar.min_date ?? '—'} → {calendar.max_date ?? '—'}</code>
            <span>未来覆盖 {formatNumber(calendar.future_coverage_days)} 天 · 最近同步 {formatDateTime(calendar.latest_sync_at)}</span>
          </div> : <p className="inline-note">本地交易日历状态暂不可用</p>}
        </div>
        <div className="dashboard-status-panel">
          <SectionHeader title="系统状态" description="服务与上游健康度" />
          {health ? <div className="dashboard-status-list dashboard-status-list--services">
            <StatusBadge value={health.status} />
            <span>数据库 <StatusBadge value={health.database} /></span>
            <span>工作进程 {health.services.WORKER ?? 0}</span>
            <span>调度进程 {health.services.SCHEDULER ?? 0}</span>
            <span>Tushare 24h 成功率 {health.tushare.success_rate == null ? '暂无样本' : `${health.tushare.success_rate}%`}</span>
            <span>重试 {formatNumber(health.tushare.retry_attempts)} · 网络失败 {formatNumber(health.tushare.network_failure_count)}</span>
          </div> : <p className="inline-note">系统运行状态暂不可用</p>}
        </div>
      </section>
      <section className="dashboard-status-panel dashboard-next-task">
        <SectionHeader title="下一任务" description="最近即将触发的启用调度" />
        <div className="dashboard-next">
          {data.next_schedule ? <><strong>{data.next_schedule.name}</strong><code>{data.next_schedule.api_name}</code><span>{formatDateTime(data.next_schedule.next_run_at)}</span></> : <span className="inline-note">暂无已启用任务</span>}
        </div>
      </section>
    </>}
  </div>
}
