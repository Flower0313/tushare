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
  const origin = useRef<{ x: number; y: number; width: number; height: number } | null>(null)
  const frame = useRef<HTMLElement>(null)
  useEffect(() => setDraft(null), [layout?.width_px, layout?.height_px])
  const size = draft ?? layout ?? {}

  function start(event: PointerEvent<HTMLButtonElement>) {
    event.preventDefault()
    event.stopPropagation()
    const bounds = frame.current?.getBoundingClientRect()
    origin.current = { x: event.clientX, y: event.clientY, width: bounds?.width ?? 480, height: bounds?.height ?? 140 }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function dimensions(event: PointerEvent<HTMLButtonElement>): ControlPanelLayout {
    const initial = origin.current!
    return {
      width_px: clamp(initial.width + event.clientX - initial.x, 480, 2000),
      height_px: clamp(initial.height + event.clientY - initial.y, 140, 720),
    }
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
    if (origin.current) setDraft(dimensions(event))
  }

  function stop(event: PointerEvent<HTMLButtonElement>) {
    if (!origin.current) return
    const next = dimensions(event)
    origin.current = null
    setDraft(next)
    void onResize?.(next)
  }

  return <section ref={frame} className={`public-dashboard__filters ${className}${editable ? ' public-dashboard__filters--editable' : ''}`}
    aria-label={label} style={{ '--panel-width': size.width_px ? `${size.width_px}px` : '100%', '--panel-height': size.height_px ? `${size.height_px}px` : 'auto' } as CSSProperties}>
    {children}
    {editable && <button type="button" className="public-dashboard__filters-resize" aria-label="调整查询条件面板宽高"
      title="拖动调整整个查询条件面板" onPointerDown={start} onPointerMove={move} onPointerUp={stop}
      onPointerCancel={() => { origin.current = null; setDraft(null) }} />}
  </section>
}
