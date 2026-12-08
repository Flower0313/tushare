import { Skeleton } from 'antd'
import { useEffect, useState } from 'react'
import { isUnauthorized } from '../api/client'
import { getSystemHealth, getTradeCalendarStatus, type SystemHealth, type TradeCalendarStatus } from '../api/system'
import { PageHeader } from '../components/ui/PageHeader'
import { SectionHeader } from '../components/ui/SectionHeader'
import { StatePanel } from '../components/ui/StatePanel'
import { StatusBadge } from '../components/ui/StatusBadge'
import { formatDateTime, formatNumber } from '../utils/formatters'

export function SystemStatusPage() {
  const [health, setHealth] = useState<SystemHealth>()
  const [calendar, setCalendar] = useState<TradeCalendarStatus>()
  const [error, setError] = useState<Error | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setError(null)
    Promise.all([getSystemHealth(controller.signal), getTradeCalendarStatus(controller.signal)])
      .then(([system, tradeCalendar]) => { setHealth(system); setCalendar(tradeCalendar) })
      .catch((reason: unknown) => { if (!controller.signal.aborted) setError(reason as Error) })
    return () => controller.abort()
  }, [reloadKey])

  const failed = error !== null
  const loading = !failed && (!health || !calendar)

  return <div className="page page-enter system-status-page">
    <PageHeader title="系统状态" description="工作进程、调度进程、交易日历与 Tushare 上游健康状态。" />
    {failed ? <StatePanel
      tone={isUnauthorized(error) ? 'auth' : 'error'}
      title={isUnauthorized(error) ? '需要操作员认证' : '无法读取系统健康数据'}
      description={isUnauthorized(error)
        ? '当前浏览器没有有效的访问凭据，请通过带 Basic 认证的入口访问控制台后重试。'
        : '健康检查接口暂时不可用，这不代表进程已停止；重试或稍后再看。'}
      detail={isUnauthorized(error) ? null : error.message}
      onRetry={() => setReloadKey((value) => value + 1)}
    /> : loading ? <Skeleton active paragraph={{ rows: 6 }} /> : <>
      <section className="status-band"><StatusBadge value={health!.status} /><strong>整体运行状态</strong><span>{health!.missing_services.length ? `缺少：${health!.missing_services.join(', ')}` : '核心服务已全部上线'}</span></section>
      <section className="system-section"><SectionHeader title="服务进程" description="状态来自各独立进程的心跳。" /><div className="service-grid">{['API', 'WORKER', 'SCHEDULER', 'MAINTENANCE'].map((name) => <div key={name}><StatusBadge value={(health!.services[name] ?? 0) > 0 ? 'HEALTHY' : 'UNHEALTHY'} /><span>{serviceName(name)}</span><strong>{health!.services[name] ?? 0}</strong></div>)}</div></section>
      <section className="system-section"><SectionHeader title="交易日历" description="动态参数解析优先使用本地覆盖。" /><dl className="fact-grid">
        <div className="fact"><dt>状态</dt><dd><StatusBadge value={calendar!.status} /></dd></div>
        <div className="fact"><dt>覆盖范围</dt><dd><code>{calendar!.min_date ?? '—'} → {calendar!.max_date ?? '—'}</code></dd></div>
        <div className="fact"><dt>未来覆盖</dt><dd>{formatNumber(calendar!.future_coverage_days)} 天</dd></div>
        <div className="fact"><dt>最近同步</dt><dd>{formatDateTime(calendar!.latest_sync_at)}</dd></div>
      </dl></section>
      <section className="system-section"><SectionHeader title="Tushare 上游健康" description={`最近 ${health!.tushare.window_hours} 小时请求统计。`} /><div className="execution-metrics"><Metric label="成功率" value={health!.tushare.success_rate == null ? '—' : `${health!.tushare.success_rate}%`} /><Metric label="请求" value={formatNumber(health!.tushare.request_count)} /><Metric label="重试" value={formatNumber(health!.tushare.retry_attempts)} /><Metric label="网络失败" value={formatNumber(health!.tushare.network_failure_count)} /></div></section>
    </>}
  </div>
}

function Metric({ label, value }: { label: string; value: string }) { return <div className="execution-metric"><span>{label}</span><strong>{value}</strong></div> }

function serviceName(name: string) {
  return ({ API: '接口服务', WORKER: '工作进程', SCHEDULER: '调度进程', MAINTENANCE: '维护进程' } as Record<string, string>)[name] ?? name
}
