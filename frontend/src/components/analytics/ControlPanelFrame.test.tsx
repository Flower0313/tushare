import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ControlPanelFrame } from './ControlPanelFrame'

describe('查询条件面板布局', () => {
  it('sets the entire panel dimensions and exposes the draft resize handle', () => {
    const html = renderToStaticMarkup(<ControlPanelFrame layout={{ width_px: 820, height_px: 260 }} label="查询控件" editable><div>控件</div></ControlPanelFrame>)
    expect(html).toContain('--panel-width:820px')
    expect(html).toContain('--panel-height:260px')
    expect(html).toContain('调整查询条件面板宽高')
  })

  it('uses the available canvas width by default', () => {
    const html = renderToStaticMarkup(<ControlPanelFrame layout={{}} label="查询控件"><div>控件</div></ControlPanelFrame>)
    expect(html).toContain('--panel-width:100%')
    expect(html).not.toContain('调整查询条件面板宽高')
  })

  it('activates compact single-row mode when dragged short instead of clipping controls', () => {
    const html = renderToStaticMarkup(<ControlPanelFrame layout={{ width_px: 420, height_px: 120 }} label="查询控件" editable><div>控件</div></ControlPanelFrame>)
    expect(html).toContain('data-compact="true"')
    expect(html).toContain('public-dashboard__filters--compact')
    expect(html).toContain('--panel-width:420px')
    expect(html).toContain('--panel-height:120px')
  })
})
