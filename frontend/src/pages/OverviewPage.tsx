import { Button, Skeleton } from 'antd'
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { isUnauthorized } from '../api/client'
import { getScheduleDashboard } from '../api/schedules'
import { getSystemHealth, getTradeCalendarStatus, type SystemHealth, type TradeCalendarStatus } from '../api/system'
import type { ScheduleDashboard } from '../types/schedule'
import { PageHeader } from '../components/ui/PageHeader'
import { ArrowRightOutlined, ClockCircleOutlined, ReloadOutlined, PlusOutlined } from '@ant-design/icons'
import { CoreApis } from '../features/api-catalog/CoreApis'
import { SignalMesh } from '../components/SignalMesh'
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
    setData(null)
    getScheduleDashboard(controller.signal)
      .then(setData)
      .catch((reason: unknown) => { if (!controller.signal.aborted) setError(reason as Error) })
    // Calendar and upstream health are supporting context; their absence must not
    // blank the page, so they degrade to their own inline notice.
    getTradeCalendarStatus(controller.signal).then(setCalendar).catch(() => { if (!controller.signal.aborted) setCalendar(null) })
    getSystemHealth(controller.signal).then(setHealth).catch(() => { if (!controller.signal.aborted) setHealth(null) })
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

  return <div className="pulse">
    <header className="pulse-head">
      <h1>采集总览</h1>
      <Button aria-label="刷新概览" icon={<ReloadOutlined />} onClick={() => setReloadKey(key => key + 1)} />
      <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/apis')}>发起采集</Button>
    </header>
    {!data ? <Skeleton active paragraph={{ rows: 6 }} /> : <>
      <section className="pulse-hero" aria-label="今日运行概览">
        <SignalMesh />
        <div className="pulse-count">
          <span>今日已运行</span>
          <div><strong>{formatNumber(data.today_run)}</strong> 次</div>
          <Link to="/tasks"><ClockCircleOutlined /> 今日计划 {formatNumber(data.today_planned)} 次 <ArrowRightOutlined /></Link>
        </div>
        <div className="pulse-metrics">
          {([
            ['成功', data.success, '/history'], ['运行中', data.running, '/history/running'],
            ['失败', data.failed, '/history/exceptions'], ['删除后同步失败', data.failed_after_delete, '/history/exceptions'],
            ['待生产验收', data.pending_production_validation, '/validations'],
          ] as const).map(([label, value, path]) => <Link key={label} to={path}>
            <span>{label}</span><b>{formatNumber(value)}</b>
          </Link>)}
        </div>
      </section>
      <div className="pulse-grid">
        <section className="pulse-panel">
          <header><h2>常用接口</h2><Link to="/apis">全部接口 <ArrowRightOutlined /></Link></header>
          <CoreApis />
        </section>
        <section className="pulse-panel">
          <header><h2>系统状态</h2><Link to="/system">查看详情 <ArrowRightOutlined /></Link></header>
          {health ? <div className="pulse-health">
            <div><span>服务健康度</span><StatusBadge value={health.status} /></div>
            <div><span>数据库</span><StatusBadge value={health.database} /></div>
            <div><span>工作进程 / 调度进程</span><b>{health.services.WORKER ?? 0} / {health.services.SCHEDULER ?? 0}</b></div>
            <div><span>Tushare 24h 成功率</span><b>{health.tushare.success_rate == null ? '暂无样本' : health.tushare.success_rate + '%'}</b></div>
            <div><span>重试 / 网络失败</span><b>{formatNumber(health.tushare.retry_attempts)} / {formatNumber(health.tushare.network_failure_count)}</b></div>
          </div> : <p>服务状态暂不可用</p>}
        </section>
        <section className="pulse-panel">
          <header><h2>最近失败任务</h2><Link to="/history/exceptions">异常任务 <ArrowRightOutlined /></Link></header>
          {data.recent_failures.map(item => <Link key={item.execution_id} className="pulse-failure" to={'/history?execution=' + encodeURIComponent(item.execution_id)}>
            <code>{item.api_name}</code><StatusBadge value={item.status} /><time>{formatDateTime(item.queued_at)}</time>
            <span>{item.error_message || '暂无详细信息'}</span>
          </Link>)}
          {!data.recent_failures.length && <p>最近没有失败任务</p>}
        </section>
        <section className="pulse-panel">
          <header><h2>交易日历</h2>{calendar && <StatusBadge value={calendar.status} />}</header>
          {calendar ? <><code>{calendar.min_date ?? '—'} → {calendar.max_date ?? '—'}</code>
            <p>未来覆盖 {formatNumber(calendar.future_coverage_days)} 天 · 最近同步 {formatDateTime(calendar.latest_sync_at)}</p></> : <p>本地交易日历暂不可用</p>}
        </section>
      </div>
      <section className="pulse-panel">
        <header><h2>下一任务</h2><Link to="/tasks">定时任务 <ArrowRightOutlined /></Link></header>
        {data.next_schedule ? <div className="dashboard-next"><strong>{data.next_schedule.name}</strong><code>{data.next_schedule.api_name}</code><span>{formatDateTime(data.next_schedule.next_run_at)}</span></div> : <p>暂无已启用任务</p>}
      </section>
    </>}
  </div>
}
