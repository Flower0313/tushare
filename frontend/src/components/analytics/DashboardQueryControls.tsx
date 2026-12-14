import { DownOutlined, FilterOutlined, UpOutlined } from '@ant-design/icons'
import { Button, message } from 'antd'
import { useEffect, useRef, useState } from 'react'
import type { QueryControl } from '../../api/analytics'
import { QueryControlInput } from './QueryControlInput'
import { QueryControlFrame } from './QueryControlFrame'
import { ControlPanelFrame, type ControlPanelLayout } from './ControlPanelFrame'
import type { ViewerValues } from './publicFilters'
import '../../pages/publicDashboard.css'

function activeFilterCount(values: ViewerValues): number {
  return Object.values(values).filter((item) => {
    if (item == null || item === '') return false
    if (Array.isArray(item)) return item.length > 0
    if (typeof item === 'object') return Object.values(item).some((nested) => nested != null && nested !== '')
    return true
  }).length
}

export function DashboardQueryControls({ dashboardId, controls, layout, value, onApply, onResize }: {
  dashboardId: number
  controls: QueryControl[]
  layout?: ControlPanelLayout
  value: ViewerValues
  onApply: (next: ViewerValues) => void
  onResize?: (layout: ControlPanelLayout) => void | Promise<void>
}) {
  const [draft, setDraft] = useState<ViewerValues>(value)
  const [more, setMore] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const debounce = useRef<number | null>(null)
  useEffect(() => () => { if (debounce.current) window.clearTimeout(debounce.current) }, [])
  const sorted = [...controls].sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
  const activeCount = activeFilterCount(value)
  const hasSubmit = sorted.some((control) => control.trigger === 'submit')
  const hiddenCount = Math.max(0, sorted.length - 5)

  function change(control: QueryControl, nextValue: ViewerValues[string]) {
    const next = { ...draft, [control.parameter_name]: nextValue }
    const changed = new Set([control.id])
    let found = true
    while (found) {
      found = false
      for (const child of sorted) {
        if (!child.locked && child.depends_on?.some((parent) => changed.has(parent)) && !changed.has(child.id)) {
          next[child.parameter_name] = null
          changed.add(child.id)
          found = true
        }
      }
    }
    if (changed.size > 1) message.info('上级条件已改变，下级条件已清空')
    setDraft(next)
    if (control.trigger !== 'submit') {
      if (debounce.current) window.clearTimeout(debounce.current)
      const immediate = { ...value }
      for (const item of sorted) if (item.trigger !== 'submit' || changed.has(item.id)) {
        immediate[item.parameter_name] = next[item.parameter_name]
      }
      debounce.current = window.setTimeout(() => onApply(immediate), 350)
    }
  }

  function reset(defaults: boolean) {
    if (debounce.current) window.clearTimeout(debounce.current)
    const next = Object.fromEntries(sorted.map((control) => [control.parameter_name,
      control.locked ? value[control.parameter_name] ?? control.default_value ?? null : defaults ? control.default_value ?? null : null]))
    setDraft(next)
    onApply(next)
  }

  function submit() {
    if (debounce.current) window.clearTimeout(debounce.current)
    onApply(draft)
    setMobileOpen(false)
  }

  return (
    <ControlPanelFrame
      layout={layout}
      editable={Boolean(onResize)}
      onResize={onResize}
      className={`analytics-draft-controls${mobileOpen ? ' is-mobile-open' : ''}`}
      label="草稿查询控件"
    >
      <div className="public-dashboard__filter-head">
        <div className="public-dashboard__filter-title">
          <FilterOutlined aria-hidden="true" />
          <strong>查询条件</strong>
          <span className="public-dashboard__filter-badge">生效 {activeCount} 项</span>
        </div>
        <div className="public-dashboard__filter-tools">
          {onResize && (
            <Button size="small" type="text" onClick={() => onResize({ width_px: null, height_px: null })}>
              适应画布
            </Button>
          )}
          <Button size="small" type="text" onClick={() => reset(false)}>清空</Button>
          <Button size="small" type="text" onClick={() => reset(true)}>重置</Button>
          <Button
            size="small"
            type="text"
            className="public-dashboard__mobile-toggle"
            icon={mobileOpen ? <UpOutlined /> : <DownOutlined />}
            onClick={() => setMobileOpen((current) => !current)}
          >
            {mobileOpen ? '收起' : '展开'}
          </Button>
        </div>
      </div>

      <div className="public-dashboard__filter-body">
        <div className="public-dashboard__filter-grid">
          {sorted.filter((_, index) => more || index < 5).map((control) => (
            <QueryControlFrame control={control} key={control.id}>
              <QueryControlInput
                control={control}
                dashboardId={dashboardId}
                value={draft[control.parameter_name]}
                allValues={draft}
                disabled={Boolean(control.locked)}
                onChange={(next) => change(control, next)}
              />
            </QueryControlFrame>
          ))}
          {(hiddenCount > 0 || hasSubmit) && (
            <div className="public-dashboard__filter-inline-actions">
              {hiddenCount > 0 && (
                <Button
                  size="small"
                  type="text"
                  icon={more ? <UpOutlined /> : <DownOutlined />}
                  onClick={() => setMore((current) => !current)}
                >
                  {more ? '收起筛选' : `更多筛选 (${hiddenCount})`}
                </Button>
              )}
              {hasSubmit && (
                <Button type="primary" onClick={submit}>查询</Button>
              )}
            </div>
          )}
        </div>
      </div>
    </ControlPanelFrame>
  )
}
