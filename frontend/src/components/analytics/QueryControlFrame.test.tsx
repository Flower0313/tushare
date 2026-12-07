import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { QueryControlFrame } from './QueryControlFrame'

describe('查询控件布局', () => {
  it('places the title to the left of the input', () => {
    const html = renderToStaticMarkup(<QueryControlFrame control={{ name: '证券代码', width: 'wide', title_position: 'left' }}><input /></QueryControlFrame>)
    expect(html).toContain('public-filter--title-left')
    expect(html).toContain('--control-width:380px')
    expect(html).toContain('证券代码')
  })

  it('keeps old width presets and top title as defaults', () => {
    const html = renderToStaticMarkup(<QueryControlFrame control={{ name: '市场', width: 'wide' }}><input /></QueryControlFrame>)
    expect(html).toContain('public-filter--title-top')
    expect(html).toContain('--control-width:380px')
  })
})
