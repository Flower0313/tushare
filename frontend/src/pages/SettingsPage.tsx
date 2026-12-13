import { Alert, Button, Descriptions, Input, Segmented, message } from 'antd'
import { useEffect, useState } from 'react'
import {
  getTushareTokenStatus,
  replaceTushareToken,
  restoreEnvironmentTushareToken,
  type TushareTokenStatus,
} from '../api/settings'
import type { MarketColorScheme, ThemeMode } from '../components/theme/themeContext'
import { useTheme } from '../components/theme/useTheme'
import { PageHeader } from '../components/ui/PageHeader'
import { StatePanel } from '../components/ui/StatePanel'
import { isUnauthorized } from '../api/client'

const sourceLabels: Record<TushareTokenStatus['source'], string> = {
  RUNTIME_OVERRIDE: '设置页配置',
  ENVIRONMENT: '服务端环境配置',
  NONE: '未配置',
}

export function SettingsPage() {
  const { mode, setMode, marketScheme, setMarketScheme } = useTheme()
  const [tokenStatus, setTokenStatus] = useState<TushareTokenStatus | null>(null)
  const [token, setToken] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [restoring, setRestoring] = useState(false)
  const [loadError, setLoadError] = useState<Error | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setLoadError(null)
    setLoading(true)
    getTushareTokenStatus(controller.signal)
      .then((status) => {
        setTokenStatus(status)
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setLoadError(error as Error)
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [reloadKey])

  const saveToken = async () => {
    const normalized = token.trim()
    if (!normalized) {
      message.warning('请输入 Tushare Token')
      return
    }
    setSaving(true)
    try {
      const status = await replaceTushareToken(normalized)
      setTokenStatus(status)
      setToken('')
      message.success('Tushare Token 已更新')
    } catch (error) {
      message.error((error as Error).message)
    } finally {
      setSaving(false)
    }
  }

  const restoreEnvironment = async () => {
    setRestoring(true)
    try {
      const status = await restoreEnvironmentTushareToken()
      setTokenStatus(status)
      setToken('')
      message.success(status.configured ? '已恢复服务端环境 Token' : '已移除自定义 Token')
    } catch (error) {
      message.error((error as Error).message)
    } finally {
      setRestoring(false)
    }
  }

  return (
    <div className="page page-enter settings-page">
      <PageHeader title="设置" description="界面偏好、运行环境和安全配置。" />

      {loadError && <StatePanel
        tone={isUnauthorized(loadError) ? 'auth' : 'error'}
        title={isUnauthorized(loadError) ? '需要操作员认证' : '无法读取令牌状态'}
        description={isUnauthorized(loadError)
          ? '当前浏览器没有有效的访问凭据，请通过带 Basic 认证的入口访问控制台后重试。'
          : '服务端暂未返回 Tushare 令牌配置，下面的表单仍可用，但状态可能不是最新的。'}
        detail={loadError.message}
        onRetry={() => setReloadKey((value) => value + 1)}
      />}

      <section className="settings-section">
        <div className="settings-prefs-grid">
          <div className="settings-pref-block">
            <h2>界面主题</h2>
            <p>选择纯净浅色、纯黑暗黑，或自动跟随操作系统。</p>
            <Segmented
              value={mode}
              onChange={(value) => setMode(value as ThemeMode)}
              options={[
                { label: '浅色', value: 'light' },
                { label: '深色', value: 'dark' },
                { label: '跟随系统', value: 'system' },
              ]}
            />
          </div>
          <div className="settings-pref-block">
            <h2>行情涨跌配色</h2>
            <p>应用于 K 线、成交量、交叉表与指标变化胶囊。</p>
            <Segmented
              value={marketScheme}
              onChange={(value) => setMarketScheme(value as MarketColorScheme)}
              options={[
                { label: '红涨绿跌（A 股）', value: 'cn' },
                { label: '绿涨红跌（国际）', value: 'intl' },
              ]}
            />
          </div>
        </div>
      </section>

      <section className="settings-section settings-credential">
        <div className="settings-credential__heading">
          <div>
            <h2>Tushare 访问令牌</h2>
            <p>用于预览、手动同步、Worker 和定时任务访问 Tushare。</p>
          </div>
          <span className={tokenStatus?.configured ? 'tag-pill tag-pill--success' : 'tag-pill'}>
            {loading ? '读取中' : sourceLabels[tokenStatus?.source ?? 'NONE']}
          </span>
        </div>
        <Alert
          type="info"
          showIcon
          message="服务端不会回显 Token 明文"
          description="页面只显示掩码前缀；保存后会在数秒内同步到独立 Worker。需要更换时直接输入完整新 Token。"
        />
        <div className="settings-token-form">
          <label htmlFor="tushare-token">Token</label>
          <Input.Password
            id="tushare-token"
            value={token}
            disabled={loading || saving || restoring}
            onChange={(event) => setToken(event.target.value)}
            onPressEnter={saveToken}
            placeholder={
              tokenStatus?.configured
                ? `当前：${tokenStatus.token_masked}（${tokenStatus.token_length} 位），输入新值以替换`
                : '请输入 Tushare Token'
            }
            autoComplete="off"
            spellCheck={false}
          />
          <div className="settings-token-form__actions">
            <Button type="primary" loading={saving} onClick={saveToken}>
              保存 Token
            </Button>
            {tokenStatus?.source === 'RUNTIME_OVERRIDE' ? (
              <Button loading={restoring} onClick={restoreEnvironment}>
                恢复环境配置
              </Button>
            ) : null}
          </div>
        </div>
        {tokenStatus?.updated_at ? (
          <p className="settings-credential__meta">
            最近更新：{new Date(tokenStatus.updated_at).toLocaleString('zh-CN')}
          </p>
        ) : null}
      </section>

      <Descriptions
        bordered
        column={1}
        items={[
          { key: 'api', label: '接口基础地址', children: '/api' },
          { key: 'timezone', label: '默认时区', children: 'Asia/Shanghai' },
          {
            key: 'token',
            label: 'Tushare 访问令牌',
            children: tokenStatus?.configured ? sourceLabels[tokenStatus.source] : '未配置',
          },
          {
            key: 'database',
            label: 'PostgreSQL 数据库',
            children: '连接状态请查看“系统状态”',
          },
        ]}
      />
    </div>
  )
}
