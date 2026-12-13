import { ArrowRightOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons'
import { Button, Skeleton } from 'antd'
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { isUnauthorized } from '../api/client'
import { getScheduleDashboard } from '../api/schedules'
import { getSystemHealth, getTradeCalendarStatus, type SystemHealth, type TradeCalendarStatus } from '../api/system'
import { PageHeader } from '../components/ui/PageHeader'
import { StatePanel } from '../components/ui/StatePanel'
import { StatusBadge } from '../components/ui/StatusBadge'
import { CoreApis } from '../features/api-catalog/CoreApis'
import type { ScheduleDashboard } from '../types/schedule'
import { formatDateTime, formatNumber } from '../utils/formatters'

export function OverviewPage() {
  const navigate = useNavigate()
  const [data, setData] = useState<ScheduleDashboard | null>(null)
  const [error, setError] = useState<Error | null>(null)
  const [calendar, setCalendar] = useState<TradeCalendarStatus | null>(null)
  const [health, setHealth] = useState<SystemHealth | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setError(null)
    setRefreshing(true)
    getScheduleDashboard(controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return
        setData(result)
        setUpdatedAt(new Date())
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) setError(reason as Error)
      })
      .finally(() => {
        if (!controller.signal.aborted) setRefreshing(false)
      })
    getTradeCalendarStatus(controller.signal)
      .then((result) => { if (!controller.signal.aborted) setCalendar(result) })
      .catch(() => { if (!controller.signal.aborted) setCalendar(null) })
    getSystemHealth(controller.signal)
      .then((result) => { if (!controller.signal.aborted) setHealth(result) })
      .catch(() => { if (!controller.signal.aborted) setHealth(null) })
    return () => controller.abort()
  }, [reloadKey])

  if (error && !data) {
    return (
      <div className="schedule-center">
        <PageHeader title="采集总览" description="查看今日调度、数据采集与本地交易日历状态。" />
        <StatePanel
          tone={isUnauthorized(error) ? 'auth' : 'error'}
          title={isUnauthorized(error) ? '需要操作员认证' : '概览数据加载失败'}
          description={
            isUnauthorized(error)
              ? '当前浏览器没有有效的访问凭据，请通过带 Basic 认证的入口访问控制台后重试。'
              : '暂时无法读取今日调度统计，重试即可恢复。'
          }
          detail={isUnauthorized(error) ? null : error.message}
          onRetry={() => setReloadKey((value) => value + 1)}
        />
      </div>
    )
  }

  return (
    <div className="terminal-overview">
      <header className="terminal-head">
        <div className="terminal-head__title">
          <h1>采集总览</h1>
          <div className="terminal-head__meta">
            <span>实时调度与行情数据入库监控</span>
            {updatedAt && (
              <span>
                · {refreshing ? '正在更新…' : `更新于 ${updatedAt.toLocaleTimeString('zh-CN', { hour12: false })}`}
              </span>
            )}
          </div>
        </div>
        <div className="terminal-head__actions">
          <Button
            aria-label="刷新概览"
            icon={<ReloadOutlined spin={refreshing} />}
            onClick={() => setReloadKey((key) => key + 1)}
          >
            刷新
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/apis')}>
            发起采集
          </Button>
        </div>
      </header>

      {!data ? (
        <Skeleton active paragraph={{ rows: 7 }} />
      ) : (
        <>
          <section className="terminal-strip" aria-label="今日运行概览">
            <Link to="/tasks" className="terminal-kpi">
              <div className="terminal-kpi__head">
                <span>今日已运行</span>
                <span className="terminal-kpi__dot" aria-hidden="true" />
              </div>
              <strong className="terminal-kpi__value">{formatNumber(data.today_run)}</strong>
              <span className="terminal-kpi__sub">计划 {formatNumber(data.today_planned)} 次</span>
            </Link>

            <Link to="/history" className="terminal-kpi terminal-kpi--success">
              <div className="terminal-kpi__head">
                <span>执行成功</span>
                <span className="terminal-kpi__dot" aria-hidden="true" />
              </div>
              <strong className="terminal-kpi__value">{formatNumber(data.success)}</strong>
              <span className="terminal-kpi__sub">
                {data.today_run > 0 ? `${Math.round((data.success / data.today_run) * 100)}% 成功率` : '暂无样本'}
              </span>
            </Link>

            <Link
              to="/history/running"
              className={`terminal-kpi terminal-kpi--info${data.running > 0 ? ' terminal-kpi--live' : ''}`}
            >
              <div className="terminal-kpi__head">
                <span>运行中</span>
                <span className="terminal-kpi__dot" aria-hidden="true" />
              </div>
              <strong className="terminal-kpi__value">{formatNumber(data.running)}</strong>
              <span className="terminal-kpi__sub">{data.running > 0 ? '实时任务进行中' : '当前空闲'}</span>
            </Link>

            <Link
              to="/history/exceptions"
              className={`terminal-kpi terminal-kpi--danger${data.failed > 0 ? ' has-alert' : ''}`}
            >
              <div className="terminal-kpi__head">
                <span>失败任务</span>
                <span className="terminal-kpi__dot" aria-hidden="true" />
              </div>
              <strong className="terminal-kpi__value">{formatNumber(data.failed)}</strong>
              <span className="terminal-kpi__sub">{data.failed > 0 ? '需优先排查' : '无异常'}</span>
            </Link>

            <Link
              to="/history/exceptions"
              className={`terminal-kpi terminal-kpi--danger${data.failed_after_delete > 0 ? ' has-alert' : ''}`}
            >
              <div className="terminal-kpi__head">
                <span>删后同步失败</span>
                <span className="terminal-kpi__dot" aria-hidden="true" />
              </div>
              <strong className="terminal-kpi__value">{formatNumber(data.failed_after_delete)}</strong>
              <span className="terminal-kpi__sub">数据完整性告警</span>
            </Link>

            <Link to="/validations" className="terminal-kpi terminal-kpi--warning">
              <div className="terminal-kpi__head">
                <span>待生产验收</span>
                <span className="terminal-kpi__dot" aria-hidden="true" />
              </div>
              <strong className="terminal-kpi__value">{formatNumber(data.pending_production_validation)}</strong>
              <span className="terminal-kpi__sub">前往验收矩阵</span>
            </Link>
          </section>

          <div className="terminal-grid">
            <section className="terminal-panel">
              <header className="terminal-panel__head">
                <h2>最近失败任务</h2>
                <Link to="/history/exceptions" className="terminal-panel__link">
                  全部异常 <ArrowRightOutlined />
                </Link>
              </header>
              {data.recent_failures.length ? (
                <div className="terminal-failure-list">
                  {data.recent_failures.map((item) => (
                    <Link
                      key={item.execution_id}
                      className="terminal-failure"
                      to={`/history?execution=${encodeURIComponent(item.execution_id)}`}
                    >
                      <div className="terminal-failure__top">
                        <code>{item.api_name}</code>
                        <StatusBadge value={item.status} />
                      </div>
                      <time className="terminal-failure__time">{formatDateTime(item.queued_at)}</time>
                      <span className="terminal-failure__msg">{item.error_message || '暂无详细信息'}</span>
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="terminal-panel__empty">最近没有失败任务，所有入库链路运行平稳。</p>
              )}
            </section>

            <section className="terminal-panel">
              <header className="terminal-panel__head">
                <h2>系统健康与上游监控</h2>
                <Link to="/system" className="terminal-panel__link">
                  查看详情 <ArrowRightOutlined />
                </Link>
              </header>
              {health ? (
                <div className="terminal-kv">
                  <div>
                    <span>整体服务状态</span>
                    <StatusBadge value={health.status} />
                  </div>
                  <div>
                    <span>PostgreSQL 数据库</span>
                    <StatusBadge value={health.database} />
                  </div>
                  <div>
                    <span>Worker / Scheduler</span>
                    <b>
                      {health.services.WORKER ?? 0} / {health.services.SCHEDULER ?? 0}
                    </b>
                  </div>
                  <div>
                    <span>Tushare 24h 成功率</span>
                    <div className="terminal-kv__bar">
                      {health.tushare.success_rate != null && (
                        <span className="terminal-kv__meter" aria-hidden="true">
                          <i style={{ width: `${Math.min(100, Math.max(0, health.tushare.success_rate))}%` }} />
                        </span>
                      )}
                      <b>{health.tushare.success_rate == null ? '暂无样本' : `${health.tushare.success_rate}%`}</b>
                    </div>
                  </div>
                  <div>
                    <span>重试 / 网络失败</span>
                    <b>
                      {formatNumber(health.tushare.retry_attempts)} / {formatNumber(health.tushare.network_failure_count)}
                    </b>
                  </div>
                </div>
              ) : (
                <p className="terminal-panel__empty">服务状态暂不可用</p>
              )}
            </section>

            <section className="terminal-panel">
              <header className="terminal-panel__head">
                <h2>常用行情接口</h2>
                <Link to="/apis" className="terminal-panel__link">
                  全部接口 <ArrowRightOutlined />
                </Link>
              </header>
              <CoreApis />
            </section>

            <div className="terminal-stack">
              <section className="terminal-panel">
                <header className="terminal-panel__head">
                  <h2>交易日历覆盖</h2>
                  {calendar && <StatusBadge value={calendar.status} />}
                </header>
                {calendar ? (
                  <>
                    <code className="terminal-range">
                      {calendar.min_date ?? '—'} → {calendar.max_date ?? '—'}
                    </code>
                    <p className="terminal-subtext">
                      未来覆盖 {formatNumber(calendar.future_coverage_days)} 天 · 最近同步{' '}
                      {formatDateTime(calendar.latest_sync_at)}
                    </p>
                  </>
                ) : (
                  <p className="terminal-panel__empty">本地交易日历暂不可用</p>
                )}
              </section>

              <section className="terminal-panel">
                <header className="terminal-panel__head">
                  <h2>下一调度任务</h2>
                  <Link to="/tasks" className="terminal-panel__link">
                    定时任务 <ArrowRightOutlined />
                  </Link>
                </header>
                {data.next_schedule ? (
                  <div className="dashboard-next">
                    <strong>{data.next_schedule.name}</strong>
                    <code>{data.next_schedule.api_name}</code>
                    <span>{formatDateTime(data.next_schedule.next_run_at)}</span>
                  </div>
                ) : (
                  <p className="terminal-panel__empty">暂无已启用任务</p>
                )}
              </section>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
