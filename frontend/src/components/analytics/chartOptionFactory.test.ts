import { describe, expect, it } from 'vitest'
import type { Chart, ChartData } from '../../api/analytics'
import { extractCandlestickReadout, formatCandlestickSubtitle, mergeCandlestickHistory } from './candlestickMeta'
import { chartOption, treemapNodes } from './chartOptionFactory'

function chart(chart_type: Chart['chart_type'], config: Record<string, unknown>): Chart {
  return { id: 1, title: '测试图表', chart_type, config: { version: 2, chart_type, ...config } } as Chart
}

describe('统一 ECharts 选项', () => {
  it('K 线按开收低高字段映射，并联动成交量坐标系', () => {
    const data = { columns: ['trade_date', 'open', 'close', 'low', 'high', 'vol'], rows: [
      { trade_date: '2026-10-24', open: 10, close: 12, low: 9, high: 13, vol: 200 },
    ], points: [], truncated: false } satisfies ChartData
    const option = chartOption(chart('candlestick', {
      time_field: 'trade_date', open_field: 'open', close_field: 'close', low_field: 'low', high_field: 'high', volume_field: 'vol',
    }), data)
    const series = option.series as Array<{ type: string; encode: { y: string[] }; xAxisIndex?: number }>
    expect(series[0].encode.y).toEqual(['open', 'close', 'low', 'high'])
    expect(series[1].type).toBe('bar')
    expect(series[1].xAxisIndex).toBe(1)
  })

  it('矩形树按稳定层级汇总正值，空维度进入未分类', () => {
    const nodes = treemapNodes([
      { sector: '金融', code: 'A', metric_0: 2 },
      { sector: '金融', code: 'A', metric_0: 3 },
      { sector: null, code: 'B', metric_0: 5 },
      { sector: '金融', code: 'C', metric_0: -2 },
    ], ['sector', 'code'])
    expect(nodes).toEqual([
      { name: '金融', value: 5, children: [{ name: 'A', value: 5 }] },
      { name: '未分类', value: 5, children: [{ name: 'B', value: 5 }] },
    ])
  })

  it('饼图 Top N 将剩余正值合并为其他', () => {
    const data = { columns: ['sector', 'metric_0'], rows: [
      { sector: 'A', metric_0: 8 }, { sector: 'B', metric_0: 5 }, { sector: 'C', metric_0: 3 },
    ], points: [], truncated: false } satisfies ChartData
    const option = chartOption(chart('pie', { dimensions: ['sector'], metrics: [{ field: 'amount', aggregation: 'SUM' }], top_n: 2, merge_others: true }), data)
    expect((option.dataset as { source: Array<{ label: string; value: number }> }).source).toEqual([
      { label: 'A', value: 8 }, { label: 'B', value: 5 }, { label: '其他', value: 3 },
    ])
    expect((option.tooltip as { formatter: string }).formatter).toContain('{d}%')
  })

  it('漏斗图在标签与悬浮提示中显示百分比', () => {
    const data = { columns: ['stage', 'metric_0'], rows: [
      { stage: '访问', metric_0: 10 }, { stage: '转化', metric_0: 4 },
    ], points: [], truncated: false } satisfies ChartData
    const option = chartOption(chart('funnel', { dimensions: ['stage'], metrics: [{ field: 'amount', aggregation: 'SUM' }] }), data)
    expect((option.tooltip as { formatter: string }).formatter).toContain('{d}%')
    expect((option.series as Array<{ label: { formatter: string } }>)[0].label.formatter).toContain('{d}%')
  })

  it('散点气泡大小按字段索引读取，不依赖固定列序', () => {
    const data = { columns: ['sector', 'size', 'x', 'y'], rows: [
      { sector: 'A', size: 100, x: 1, y: 2 },
    ], points: [], truncated: false } satisfies ChartData
    const option = chartOption(chart('scatter', { x_field: 'x', y_field: 'y', category_field: 'sector', size_field: 'size' }), data)
    const series = option.series as Array<{ symbolSize: (values: number[]) => number }>
    expect(series[0].symbolSize([0, 100, 1, 2])).toBe(30)
  })

  it('K 线支持右置价格 Y 轴、均线叠加、最新价标线与国际涨跌色切换', () => {
    const rows = Array.from({ length: 6 }, (_, i) => ({
      trade_date: `2026-10-0${i + 1}`,
      open: 10 + i,
      close: 11 + i,
      low: 9 + i,
      high: 12 + i,
      vol: 100 * (i + 1),
    }))
    const data = { columns: ['trade_date', 'open', 'close', 'low', 'high', 'vol'], rows, points: [], truncated: false } satisfies ChartData
    const cfg = { time_field: 'trade_date', open_field: 'open', close_field: 'close', low_field: 'low', high_field: 'high', volume_field: 'vol' }
    const cnOption = chartOption(chart('candlestick', cfg), data, true, undefined, 'cn')
    const intlOption = chartOption(chart('candlestick', cfg), data, true, undefined, 'intl')

    const yAxes = cnOption.yAxis as Array<{ position?: string }>
    expect(yAxes[0].position).toBe('right')

    const cnSeries = cnOption.series as Array<{ type: string; name?: string; itemStyle?: { color?: string; color0?: string }; markLine?: { data?: Array<{ yAxis: number }> } }>
    const intlSeries = intlOption.series as Array<{ itemStyle?: { color?: string; color0?: string } }>
    expect(cnSeries.map((s) => s.name)).toEqual(['价格', '成交量', 'MA5', 'MA10', 'MA20'])
    expect(cnSeries[0].markLine?.data?.[0].yAxis).toBe(16)
    expect(cnSeries[0].itemStyle?.color).toBe('#ff5b6b')
    expect(intlSeries[0].itemStyle?.color).toBe('#26c995')
  })

  it('K 线悬浮提示正确显示标题字段、自定义字段及各自的 MA/成交量数值', () => {
    const rows = Array.from({ length: 6 }, (_, i) => ({
      trade_date: `2026-10-0${6 - i}`,
      name: '平安银行',
      ts_code: '000001.SZ',
      open_qfq: 10 + (5 - i),
      close_qfq: 11 + (5 - i),
      low_qfq: 9 + (5 - i),
      high_qfq: 12 + (5 - i),
      vol: 1000 * (6 - i),
    }))
    const data = {
      columns: ['trade_date', 'open_qfq', 'close_qfq', 'low_qfq', 'high_qfq', 'vol', 'name', 'ts_code'],
      rows,
      points: [],
      truncated: false,
    } satisfies ChartData
    const cfg = {
      chart_type: 'candlestick' as const,
      version: 2 as const,
      dimensions: [],
      metrics: [],
      filters: [],
      sort_by: 'trade_date',
      sort_desc: true,
      top_n: 50,
      date_granularity: null,
      show_legend: true,
      show_labels: false,
      data_zoom: true,
      theme: 'auto' as const,
      time_field: 'trade_date',
      open_field: 'open_qfq',
      close_field: 'close_qfq',
      low_field: 'low_qfq',
      high_field: 'high_qfq',
      volume_field: 'vol',
      title_field: 'name',
      display_fields: ['ts_code'],
    }
    const option = chartOption(chart('candlestick', cfg), data)
    const source = (option.dataset as { source: Array<Record<string, unknown>> }).source
    expect(source[0].trade_date).toBe('2026-10-01')
    expect(source[source.length - 1].trade_date).toBe('2026-10-06')

    const latest = source[source.length - 1]
    const formatter = (option.tooltip as { formatter: (params: unknown) => string }).formatter
    const html = formatter([
      { axisValueLabel: '2026-10-06', seriesName: '价格', seriesType: 'candlestick', data: latest, value: latest },
      { axisValueLabel: '2026-10-06', seriesName: '成交量', seriesType: 'bar', value: latest, dimensionNames: ['trade_date', 'open_qfq', 'close_qfq', 'low_qfq', 'high_qfq', 'vol'], encode: { y: [5] } },
      { axisValueLabel: '2026-10-06', seriesName: 'MA5', seriesType: 'line', value: latest },
    ])
    expect(html).toContain('平安银行 · 2026-10-06')
    expect(html).toContain('000001.SZ')
    expect(html).toContain('6,000')
    expect(html).toContain('14')

    const readout = extractCandlestickReadout(cfg, rows)
    expect(readout?.time).toBe('2026-10-06')
    expect(readout?.title).toBe('平安银行')
    expect(readout?.extras).toEqual([{ field: 'ts_code', value: '000001.SZ' }])
    expect(formatCandlestickSubtitle(readout)).toBe('平安银行')
    expect(readout?.ma5).toBe(14)
  })

  it('K 线超长历史首屏聚焦近期窗口，移动端隐藏滑块并支持历史无缝合并', () => {
    const rows = Array.from({ length: 120 }, (_, i) => ({
      trade_date: `2026${String(Math.floor(i / 28) + 1).padStart(2, '0')}${String((i % 28) + 1).padStart(2, '0')}`,
      open: 10 + i * 0.1,
      close: 10.2 + i * 0.1,
      low: 9.8 + i * 0.1,
      high: 10.5 + i * 0.1,
      vol: 1000 + i,
    }))
    const data = { columns: ['trade_date', 'open', 'close', 'low', 'high', 'vol'], rows, points: [], truncated: true } satisfies ChartData
    const cfg = { time_field: 'trade_date', open_field: 'open', close_field: 'close', low_field: 'low', high_field: 'high', volume_field: 'vol' }

    const desktopOpt = chartOption(chart('candlestick', cfg), data, false, undefined, 'cn', false)
    const desktopZoom = desktopOpt.dataZoom as Array<{ type: string; startValue?: number; endValue?: number }>
    expect(desktopZoom.map((item) => item.type)).toEqual(['inside', 'slider'])
    expect(desktopZoom[0].startValue).toBe(120 - 66)
    expect(desktopZoom[0].endValue).toBe(119)

    const mobileOpt = chartOption(chart('candlestick', cfg), data, false, undefined, 'cn', true)
    const mobileZoom = mobileOpt.dataZoom as Array<{ type: string; startValue?: number; endValue?: number }>
    expect(mobileZoom.map((item) => item.type)).toEqual(['inside'])
    expect(mobileZoom[0].startValue).toBe(120 - 36)
    expect(mobileZoom[0].endValue).toBe(119)

    const merged = mergeCandlestickHistory(
      [{ trade_date: '20260103', close: 13 }, { trade_date: '20260104', close: 14 }],
      [{ trade_date: '20260101', close: 11 }, { trade_date: '20260102', close: 12 }, { trade_date: '20260103', close: 99 }],
      'trade_date',
    )
    expect(merged.addedCount).toBe(2)
    expect(merged.oldestTime).toBe('20260101')
    expect(merged.rows.map((r) => r.trade_date)).toEqual(['20260101', '20260102', '20260103', '20260104'])
    expect(merged.rows[2].close).toBe(13)
  })
})
