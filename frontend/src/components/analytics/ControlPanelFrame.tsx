import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react'

export interface ControlPanelLayout {
  width_px?: number | null
  height_px?: number | null
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(value)))

export function ControlPanelFrame({ layout, children, editable = false, onResize, className = '', label }: {
  layout?: ControlPanelLayout
  children: ReactNode
  editable?: boolean
  onResize?: (layout: ControlPanelLayout) => void | Promise<void>
  className?: string
  label: string
}) {
  const [draft, setDraft] = useState<ControlPanelLayout | null>(null)
  const [resizing, setResizing] = useState(false)
  const origin = useRef<{ x: number; y: number; width: number; height: number } | null>(null)
  const frame = useRef<HTMLElement>(null)
  useEffect(() => setDraft(null), [layout?.width_px, layout?.height_px])
  const size = draft ?? layout ?? {}
  const compact = size.height_px != null && size.height_px <= 156

  function start(event: PointerEvent<HTMLButtonElement>) {
    event.preventDefault()
    event.stopPropagation()
    const bounds = frame.current?.getBoundingClientRect()
    origin.current = {
      x: event.clientX,
      y: event.clientY,
      width: bounds?.width ?? 480,
      height: bounds?.height ?? 140,
    }
    setResizing(true)
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function dimensions(event: PointerEvent<HTMLButtonElement>): ControlPanelLayout {
    const initial = origin.current!
    return {
      width_px: clamp(initial.width + event.clientX - initial.x, 320, 2400),
      height_px: clamp(initial.height + event.clientY - initial.y, 88, 720),
    }
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
    if (origin.current) setDraft(dimensions(event))
  }

  function stop(event: PointerEvent<HTMLButtonElement>) {
    if (!origin.current) return
    const next = dimensions(event)
    origin.current = null
    setResizing(false)
    setDraft(next)
    void onResize?.(next)
  }

  function cancel() {
    origin.current = null
    setResizing(false)
    setDraft(null)
  }

  return (
    <section
      ref={frame}
      className={`public-dashboard__filters ${className}${editable ? ' public-dashboard__filters--editable' : ''}${compact ? ' public-dashboard__filters--compact' : ''}${resizing ? ' is-resizing' : ''}`}
      data-compact={compact ? 'true' : undefined}
      aria-label={label}
      style={{
        '--panel-width': size.width_px ? `${size.width_px}px` : '100%',
        '--panel-height': size.height_px ? `${size.height_px}px` : 'auto',
      } as CSSProperties}
    >
      {children}
      {resizing && draft?.width_px && draft?.height_px && (
        <span className="public-dashboard__resize-hud" aria-hidden="true">
          {draft.width_px} × {draft.height_px}
        </span>
      )}
      {editable && (
        <button
          type="button"
          className="public-dashboard__filters-resize"
          aria-label="调整查询条件面板宽高"
          title="拖动调整整个查询条件面板"
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={stop}
          onPointerCancel={cancel}
        />
      )}
    </section>
  )
}
