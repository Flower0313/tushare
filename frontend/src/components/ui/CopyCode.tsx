import { CheckOutlined, CopyOutlined } from '@ant-design/icons'
import { useEffect, useRef, useState } from 'react'

interface CopyCodeProps {
  value: string
  className?: string
  title?: string
}

/** One-click copyable identifier chip with brief checkmark confirmation. */
export function CopyCode({ value, className, title }: CopyCodeProps) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<number | null>(null)

  useEffect(() => () => {
    if (timer.current) window.clearTimeout(timer.current)
  }, [])

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      if (timer.current) window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => setCopied(false), 1200)
    } catch {
      /* Clipboard may be blocked in non-secure contexts. */
    }
  }

  return (
    <button
      type="button"
      className={`copy-code${copied ? ' is-copied' : ''}${className ? ` ${className}` : ''}`}
      onClick={() => void handleCopy()}
      title={copied ? '已复制' : title ?? `复制 ${value}`}
      aria-label={copied ? `已复制 ${value}` : `复制 ${value}`}
    >
      <span>{value}</span>
      {copied ? <CheckOutlined aria-hidden="true" /> : <CopyOutlined aria-hidden="true" />}
    </button>
  )
}
