import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'

const MIN_WIDTH = 260
const MAX_WIDTH = 620
const KEYBOARD_STEP = 16

export function StudioPanelResizer({ controlsId }: { controlsId?: string }) {
  const handleRef = useRef<HTMLDivElement | null>(null)
  const [width, setWidth] = useState(MIN_WIDTH)

  // The width lives on the parent grid as a CSS variable, so read it back on mount
  // instead of assuming the default — the handle may re-mount after a pane toggle.
  useEffect(() => {
    const layout = handleRef.current?.parentElement
    if (!layout) return
    const declared = Number.parseInt(
      getComputedStyle(layout).getPropertyValue('--studio-properties-width'),
      10,
    )
    if (Number.isFinite(declared)) {
      setWidth(Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, declared)))
    }
  }, [])

  const apply = useCallback((next: number) => {
    const layout = handleRef.current?.parentElement
    if (!layout) return
    const clamped = Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, Math.round(next)))
    layout.style.setProperty('--studio-properties-width', `${clamped}px`)
    setWidth(clamped)
  }, [])

  function resize(event: PointerEvent<HTMLDivElement>) {
    if (event.buttons !== 1) return
    const layout = event.currentTarget.parentElement
    if (!layout) return
    apply(layout.getBoundingClientRect().right - event.clientX)
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    // The pane sits on the right edge: ArrowLeft widens the panel, ArrowRight narrows it.
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    apply(width + (event.key === 'ArrowLeft' ? KEYBOARD_STEP : -KEYBOARD_STEP))
  }

  return <div
    ref={handleRef}
    className="analytics-studio__resize-handle"
    role="separator"
    tabIndex={0}
    aria-label="调整属性面板宽度"
    aria-orientation="vertical"
    aria-controls={controlsId}
    aria-valuenow={width}
    aria-valuemin={MIN_WIDTH}
    aria-valuemax={MAX_WIDTH}
    aria-valuetext={`${width} 像素`}
    onKeyDown={onKeyDown}
    onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
    onPointerMove={resize}
  />
}
