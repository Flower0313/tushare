import { expect, test, type Page } from '@playwright/test'

const PAGES = ['/overview', '/validations', '/metadata', '/system', '/settings', '/operations', '/history', '/tasks', '/apis'] as const

async function mock(page: Page) {
  const apis = [
    { api_name: 'daily', api_title: 'A股日线行情', status: 'ACTIVE', enabled: true, metadata_review: 'VERIFIED', maturity: 'PRODUCTION', validation_status: 'PRODUCTION_VALIDATED', subcategory: '行情数据' },
    { api_name: 'daily_basic', api_title: '每日指标', status: 'ACTIVE', enabled: true, metadata_review: 'VERIFIED', maturity: 'PRODUCTION', validation_status: 'PRODUCTION_VALIDATED', subcategory: '行情数据' },
    { api_name: 'adj_factor', api_title: '复权因子', status: 'ACTIVE', enabled: true, metadata_review: 'VERIFIED', maturity: 'VERIFIED', validation_status: 'REAL_DATA_PARTIAL', subcategory: '行情数据' },
  ]
  await page.route('**/api/apis', (route) => route.fulfill({ json: apis }))
  await page.route('**/api/system/health', (route) => route.fulfill({ json: { status: 'HEALTHY', database: 'HEALTHY', services: { API: 1, WORKER: 1, SCHEDULER: 1, MAINTENANCE: 1 }, missing_services: [], trade_calendar: {}, tushare: { status: 'HEALTHY', window_hours: 24, request_count: 4820, success_rate: 99.4, retry_attempts: 12, network_failure_count: 3, average_duration_ms: 320, error_types: {} } } }))
  await page.route('**/api/system/trade-calendar/status', (route) => route.fulfill({ json: { min_date: '19901219', max_date: '20261231', latest_sync_at: '2026-12-08T02:00:00Z', future_coverage_days: 23, status: 'HEALTHY' } }))
  await page.route('**/api/schedules/dashboard', (route) => route.fulfill({ json: { today_planned: 18, today_run: 12, success: 10, failed: 2, running: 1, failed_after_delete: 0, pending_production_validation: 4, next_schedule: { name: '每日指标同步', api_name: 'daily_basic', next_run_at: '2026-12-09T09:05:00Z' }, recent_failures: [{ execution_id: 'e3', api_name: 'report_rc', status: 'FAILED', queued_at: '2026-12-08T07:00:00Z', error_message: '上游返回 40203 频率超限' }] } }))
  await page.route('**/api/schedules?*', (route) => route.fulfill({ json: { items: [{ id: 's1', name: '日线行情每日同步', job_type: 'API_SYNC', api_name: 'daily', cron_expression: '1 17 * * *', timezone: 'Asia/Shanghai', enabled: true, last_scheduled_at: '2026-12-08T09:01:00Z', next_run_at: '2026-12-09T09:01:00Z', params: {} }], page: 1, page_size: 20, total: 1 } }))
  await page.route('**/api/executions?*', (route) => route.fulfill({ json: { items: [{ execution_id: 'e1', api_name: 'daily', source: 'SCHEDULE', status: 'RUNNING', progress_message: '正在写入第 3/8 个分片', rows_written: 12400, queued_at: '2026-12-08T09:01:00Z' }], page: 1, page_size: 20, total: 1 } }))
  await page.route('**/api/validations?*', (route) => route.fulfill({ json: { items: [{ result_id: 'v1', api_name: 'daily', scenario: '全代码单日', status: 'SUCCESS', rows_received: 5231, execution_id: 'e2', validated_at: '2026-12-08T08:30:00Z', error_type: null, notes: null }], page: 1, page_size: 100, total: 1 } }))
  await page.route('**/api/data-operations?*', (route) => route.fulfill({ json: { items: [{ operation_id: 'o1', api_name: 'daily', operation_type: 'DELETE', status: 'SUCCESS', affected_rows: 812, error_message: null, created_at: '2026-12-08T05:00:00Z', updated_at: '2026-12-08T05:01:00Z' }], page: 1, page_size: 20, total: 1 } }))
  await page.route('**/api/settings/tushare-token', (route) => route.fulfill({ json: { configured: true, source: 'RUNTIME_OVERRIDE', token_masked: 'abcd****wxyz', token_length: 40, updated_at: '2026-12-01T10:00:00Z' } }))
}

test('contrast audit', async ({ page }) => {
  test.setTimeout(240_000)
  await page.setViewportSize({ width: 1440, height: 900 })
  await mock(page)
  const report: Record<string, unknown>[] = []
  for (const mode of ['light', 'dark'] as const) {
    await page.addInitScript((theme) => localStorage.setItem('tushare-platform-theme', theme), mode)
    for (const path of PAGES) {
      await page.goto(path)
      await page.locator('.route-skeleton').waitFor({ state: 'detached' }).catch(() => undefined)
      await page.waitForTimeout(350)
      const offenders = await page.evaluate(() => {
        type RGBA = { r: number; g: number; b: number; a: number }
        const parse = (value: string): RGBA | null => {
          const match = value.match(/rgba?\(([^)]+)\)/)
          if (!match) return null
          const parts = match[1].split(/[ ,/]+/).filter(Boolean).map(Number)
          if (parts.length < 3 || parts.some(Number.isNaN)) return null
          return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 }
        }
        const channel = (c: number) => {
          const s = c / 255
          return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
        }
        const luminance = (c: RGBA) => 0.2126 * channel(c.r) + 0.7152 * channel(c.g) + 0.0722 * channel(c.b)
        const blend = (fg: RGBA, bg: RGBA): RGBA => ({
          r: fg.r * fg.a + bg.r * (1 - fg.a),
          g: fg.g * fg.a + bg.g * (1 - fg.a),
          b: fg.b * fg.a + bg.b * (1 - fg.a),
          a: 1,
        })
        const effectiveBg = (start: Element): RGBA => {
          let node: Element | null = start
          let acc: RGBA = { r: 255, g: 255, b: 255, a: 1 }
          const stack: RGBA[] = []
          while (node) {
            const bg = parse(getComputedStyle(node).backgroundColor)
            if (bg && bg.a > 0) {
              stack.push(bg)
              if (bg.a >= 0.999) break
            }
            node = node.parentElement
          }
          for (let i = stack.length - 1; i >= 0; i -= 1) acc = blend(stack[i], acc)
          return acc
        }
        const label = (el: Element) => {
          const cls = typeof el.className === 'string' ? el.className.split(' ').filter(Boolean).slice(0, 2).join('.') : ''
          return `${el.tagName.toLowerCase()}${cls ? `.${cls}` : ''}`
        }
        const results: { text: string; where: string; ratio: number; color: string; background: string; size: string; weight: string }[] = []
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
        while (walker.nextNode()) {
          const node = walker.currentNode
          const text = (node.textContent ?? '').trim()
          if (!text) continue
          const el = node.parentElement
          if (!el) continue
          const style = getComputedStyle(el)
          if (style.visibility === 'hidden' || style.display === 'none') continue
          const rect = el.getBoundingClientRect()
          if (rect.width < 2 || rect.height < 2) continue
          const fg = parse(style.color)
          if (!fg) continue
          const bg = effectiveBg(el)
          const front = blend(fg, bg)
          const l1 = luminance(front)
          const l2 = luminance(bg)
          const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
          const size = parseFloat(style.fontSize)
          const weight = Number(style.fontWeight) || 400
          const large = size >= 24 || (size >= 18.66 && weight >= 700)
          if (ratio < (large ? 3 : 4.5)) {
            results.push({ text: text.slice(0, 28), where: label(el), ratio: Math.round(ratio * 100) / 100, color: style.color, background: `rgb(${Math.round(bg.r)}, ${Math.round(bg.g)}, ${Math.round(bg.b)})`, size: `${size}px`, weight: String(weight) })
          }
        }
        return results.sort((a, b) => a.ratio - b.ratio).slice(0, 18)
      })
      for (const item of offenders) report.push({ mode, path, ...item })
    }
  }
  console.log('CONTRAST', JSON.stringify(report, null, 1))
  expect(report.length).toBe(0)
})
