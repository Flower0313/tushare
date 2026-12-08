import { ReloadOutlined, SafetyCertificateOutlined, WarningOutlined } from '@ant-design/icons'
import { Button } from 'antd'
import type { ReactNode } from 'react'

interface StatePanelProps {
  tone?: 'error' | 'auth' | 'info'
  title: string
  description: ReactNode
  detail?: string | null
  onRetry?: () => void
  retryLabel?: string
  children?: ReactNode
}

/**
 * Replaces page content when a request fails. A failed load never leaves a skeleton
 * behind: the panel is the whole answer, with the recovery next to it.
 */
export function StatePanel({ tone = 'error', title, description, detail, onRetry, retryLabel = '重试', children }: StatePanelProps) {
  const icon = tone === 'auth' ? <SafetyCertificateOutlined /> : tone === 'info' ? <WarningOutlined /> : <WarningOutlined />
  return (
    <div className="state-panel" role={tone === 'error' ? 'alert' : 'status'}>
      <span className={`state-panel__icon${tone === 'auth' ? ' state-panel__icon--auth' : tone === 'info' ? ' state-panel__icon--info' : ''}`} aria-hidden="true">
        {icon}
      </span>
      <h2>{title}</h2>
      <p>{description}</p>
      {detail && <pre className="state-panel__detail">{detail}</pre>}
      <div className="state-panel__actions">
        {onRetry && <Button icon={<ReloadOutlined />} onClick={onRetry}>{retryLabel}</Button>}
        {children}
      </div>
    </div>
  )
}
