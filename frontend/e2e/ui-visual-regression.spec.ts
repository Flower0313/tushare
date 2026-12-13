import { expect, test, type Page } from '@playwright/test'

const APIS = [
  { api_name: 'daily', api_title: 'A股日线行情', status: 'ACTIVE', enabled: true, metadata_review: 'VERIFIED', maturity: 'PRODUCTION', validation_status: 'PRODUCTION_VALIDATED', subcategory: '行情数据', category: '股票数据', description: '按交易日或代码区间提取日线行情。', visible_by_default: true },
  { api_name: 'daily_basic', api_title: '每日指标', status: 'ACTIVE', enabled: true, metadata_review: 'VERIFIED', maturity: 'PRODUCTION', validation_status: 'PRODUCTION_VALIDATED', subcategory: '行情数据', category: '股票数据', description: '每日估值与股本指标。', visible_by_default: true },
  { api_name: 'adj_factor', api_title: '复权因子', status: 'ACTIVE', enabled: true, metadata_review: 'VERIFIED', maturity: 'VERIFIED', validation_status: 'REAL_DATA_PARTIAL', subcategory: '行情数据', category: '股票数据', description: '复权因子，用于前复权与后复权计算。', visible_by_default: true },
  { api_name: 'income_vip', api_title: '利润表', status: 'ACTIVE', enabled: true, metadata_review: 'VERIFIED', maturity: 'VERIFIED', validation_status: 'METADATA_VERIFIED', subcategory: '财务数据', category: '股票数据', description: '上市公司利润表，按报告期披露。', visible_by_default: true },
  { api_name: 'report_rc', api_title: '卖方盈利预测', status: 'ACTIVE', enabled: true, metadata_review: 'REVIEWED', maturity: 'EXPERIMENTAL', validation_status: 'METADATA_VERIFIED', subcategory: '特色数据', category: '股票数据', description: '卖方分析师盈利预测明细。', visible_by_default: true },
  { api_name: 'stk_holdertrade', api_title: '股东增减持', status: 'DEPRECATED', enabled: false, metadata_review: 'REVIEWED', maturity: 'VERIFIED', validation_status: 'METADATA_VERIFIED', subcategory: '股东数据', category: '股票数据', description: '股东增减持公告明细。', visible_by_default: false },
]

const SCHEDULES = {
  items: [
    { id: 's1', name: '日线行情每日同步', job_type: 'API_SYNC', api_name: 'daily', cron_expression: '1 17 * * *', timezone: 'Asia/Shanghai', enabled: true, last_scheduled_at: '2026-12-08T09:01:00Z', next_run_at: '2026-12-09T09:01:00Z', params: { trade_date: { $dynamic: 'last_trade_date' } } },
    { id: 's2', name: '每日指标同步', job_type: 'API_SYNC', api_name: 'daily_basic', cron_expression: '5 17 * * *', timezone: 'Asia/Shanghai', enabled: true, last_scheduled_at: '2026-12-08T09:05:00Z', next_run_at: '2026-12-09T09:05:00Z', params: { trade_date: { $dynamic: 'last_trade_date' } } },
    { id: 's3', name: '复权因子回补', job_type: 'API_SYNC', api_name: 'adj_factor', cron_expression: '0 3 * * 0', timezone: 'Asia/Shanghai', enabled: false, last_scheduled_at: null, next_run_at: null, params: { start_date: '20210101', end_date: '20261231' } },
  ],
  page: 1,
  page_size: 20,
  total: 3,
}

const EXECUTIONS = {
  items: [
    { execution_id: 'e1', api_name: 'daily', source: 'SCHEDULE', status: 'RUNNING', progress_message: '正在写入第 3/8 个分片', rows_written: 12400, queued_at: '2026-12-08T09:01:00Z' },
    { execution_id: 'e2', api_name: 'daily_basic', source: 'MANUAL', status: 'SUCCESS', progress_message: '完成', rows_written: 5231, queued_at: '2026-12-08T08:20:00Z' },
    { execution_id: 'e3', api_name: 'report_rc', source: 'SCHEDULE', status: 'FAILED', progress_message: '上游限频', rows_written: 0, queued_at: '2026-12-08T07:00:00Z' },
  ],
  page: 1,
  page_size: 20,
  total: 3,
}

async function mockApi(page: Page) {
  await page.route('**/api/apis', (route) => route.fulfill({ json: APIS }))
  await page.route('**/api/apis/daily', (route) => route.fulfill({
    json: {
      api_name: 'daily', api_title: 'A股日线行情', description: '获取 A 股日线行情，按交易日循环提取全部历史。',
      status: 'ACTIVE', metadata_review: 'VERIFIED', maturity: 'PRODUCTION', validation_status: 'PRODUCTION_VALIDATED',
      subcategory: '行情数据', points_required: 2000, row_limit: 6000, rate_limit: {},
      params: [
        { name: 'ts_code', type: 'str', required: false, input_kind: 'text', description: '股票代码', constraints: { allow_all: true }, format: null, enum_values: [], default_value: null },
        { name: 'trade_date', type: 'str', required: false, input_kind: 'date', description: '交易日期', constraints: {}, format: 'YYYYMMDD', enum_values: [], default_value: null },
      ],
      fields: [
        { name: 'ts_code', type: 'str', description: '股票代码' },
        { name: 'trade_date', type: 'str', description: '交易日期' },
        { name: 'close', type: 'float', description: '收盘价' },
      ],
      fetch_strategy: { type: 'date_range' }, unique_keys: ['ts_code', 'trade_date'], default_order_by: [],
      reset_completeness_policy: { type: 'NONE' }, default_unique_keys: ['ts_code', 'trade_date'], effective_unique_keys: ['ts_code', 'trade_date'],
    },
  }))
  await page.route('**/api/system/health', (route) => route.fulfill({
    json: {
      status: 'HEALTHY', database: 'HEALTHY',
      services: { API: 1, WORKER: 1, SCHEDULER: 1, MAINTENANCE: 1 }, missing_services: [],
      trade_calendar: {}, tushare: { status: 'HEALTHY', window_hours: 24, request_count: 4820, success_rate: 99.4, retry_attempts: 12, network_failure_count: 3, average_duration_ms: 320, error_types: {} },
    },
  }))
  await page.route('**/api/system/trade-calendar/status', (route) => route.fulfill({
    json: { min_date: '19901219', max_date: '20261231', latest_sync_at: '2026-12-08T02:00:00Z', future_coverage_days: 23, status: 'HEALTHY' },
  }))
  await page.route('**/api/schedules/dashboard', (route) => route.fulfill({
    json: {
      today_planned: 18, today_run: 12, success: 10, failed: 2, running: 1, failed_after_delete: 0, pending_production_validation: 4,
      next_schedule: { name: '每日指标同步', api_name: 'daily_basic', next_run_at: '2026-12-09T09:05:00Z' },
      recent_failures: [
        { execution_id: 'e3', api_name: 'report_rc', status: 'FAILED', queued_at: '2026-12-08T07:00:00Z', error_message: '上游返回 40203 频率超限' },
        { execution_id: 'e4', api_name: 'income_vip', status: 'FAILED', queued_at: '2026-12-08T06:30:00Z', error_message: '目标表约束冲突' },
      ],
    },
  }))
  await page.route('**/api/schedules?*', (route) => route.fulfill({ json: SCHEDULES }))
  await page.route('**/api/sql-tasks/targets', (route) => route.fulfill({
    json: { items: [{ table_name: 'tushare.daily', schema_name: 'tushare', columns: ['ts_code', 'trade_date', 'close'] }] },
  }))
  await page.route('**/api/executions?*', (route) => route.fulfill({ json: EXECUTIONS }))
  await page.route('**/api/validations?*', (route) => route.fulfill({
    json: {
      items: [{ result_id: 'v1', api_name: 'daily', scenario: '全代码单日', status: 'SUCCESS', rows_received: 5231, execution_id: 'e2', validated_at: '2026-12-08T08:30:00Z', error_type: null, notes: null }],
      page: 1, page_size: 100, total: 1,
    },
  }))
  await page.route('**/api/data-operations?*', (route) => route.fulfill({
    json: {
      items: [{ operation_id: 'o1', api_name: 'daily', operation_type: 'DELETE', status: 'SUCCESS', affected_rows: 812, error_message: null, created_at: '2026-12-08T05:00:00Z', updated_at: '2026-12-08T05:01:00Z' }],
      page: 1, page_size: 20, total: 1,
    },
  }))
  await page.route('**/api/settings/tushare-token', (route) => route.fulfill({
    json: { configured: true, source: 'RUNTIME_OVERRIDE', token_masked: 'abcd****wxyz', token_length: 40, updated_at: '2026-12-01T10:00:00Z' },
  }))
}

async function shot(page: Page, name: string, fullPage = true) {
  // Fast-forward CSS animations/transitions so overlays are captured at rest
  // instead of mid-fade (which made the palette look absent in artefacts).
  await page.screenshot({ path: `test-results/visual/${name}.png`, fullPage, animations: 'disabled' })
}

/** Wait until the lazy route chunk has resolved, then let the fade-in settle. */
async function settle(page: Page) {
  await page.locator('.route-skeleton').waitFor({ state: 'detached' }).catch(() => undefined)
  await page.waitForTimeout(400)
}

for (const mode of ['light', 'dark'] as const) {
  test.describe(`desktop ${mode}`, () => {
    test.use({ viewport: { width: 1440, height: 900 } })

    test.beforeEach(async ({ page }) => {
      await page.addInitScript((theme) => localStorage.setItem('tushare-platform-theme', theme), mode)
      await mockApi(page)
    })

    test('pages', async ({ page }) => {
      for (const [path, name] of [['/overview', 'overview'], ['/validations', 'validations'], ['/metadata', 'metadata'], ['/system', 'system'], ['/settings', 'settings'], ['/operations', 'operations'], ['/history', 'history'], ['/tasks', 'tasks'], ['/apis', 'catalog']] as const) {
        await page.goto(path)
        await settle(page)
        if (path === '/apis') {
          await page.locator('.catalog-topic__trigger').first().click()
          await page.locator('.catalog-section__trigger').first().click()
          await page.waitForTimeout(200)
        }
        await shot(page, `${mode}-${name}`)
      }
    })

    test('command palette', async ({ page }) => {
      await page.goto('/overview')
      // Dev server serves unbundled modules; the shell (and its shortcut
      // listener) mounts well after the load event. Wait for it instead of
      // guessing a timeout, otherwise the keypress lands on an inert document.
      await page.locator('.app-shell').waitFor()
      await page.keyboard.press('Control+k')
      await expect(page.locator('.command-palette')).toBeVisible()
      await page.waitForTimeout(250)
      await shot(page, `${mode}-palette`, false)
      await page.locator('.command-palette__field input').fill('daily')
      await page.waitForTimeout(250)
      await expect(page.locator('.command-palette__item').first()).toBeVisible()
      await shot(page, `${mode}-palette-search`, false)
    })

    test('tasks drawer has no clipping', async ({ page }) => {
      await page.goto('/tasks')
      await page.locator('.page-heading__actions').getByRole('button', { name: '新建任务' }).click()
      // antd v6 puts the Drawer `className` on the panel (.ant-drawer-section),
      // not on the outer .ant-drawer, so target the panel itself.
      const drawer = page.locator('.schedule-editor-drawer')
      await expect(drawer).toBeVisible()
      await page.waitForTimeout(400)
      const save = page.getByRole('button', { name: '保存任务' })
      const box = await save.boundingBox()
      const viewport = page.viewportSize()!
      expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width)
      expect(box!.x).toBeGreaterThan(0)
      const scroll = await drawer.evaluate((el) => ({ scrollWidth: el.scrollWidth, clientWidth: el.clientWidth }))
      expect(scroll.scrollWidth).toBeLessThanOrEqual(scroll.clientWidth + 1)
      const body = await page.locator('.schedule-editor-drawer .ant-drawer-body').evaluate((el) => ({ scrollWidth: el.scrollWidth, clientWidth: el.clientWidth }))
      expect(body.scrollWidth).toBeLessThanOrEqual(body.clientWidth + 1)
      await shot(page, `${mode}-tasks-drawer`, false)
    })
  })
}

test('宽屏工作区各页面共用同一条对齐线', async ({ page }) => {
  await mockApi(page)
  await page.setViewportSize({ width: 2560, height: 1279 })
  const routes = ['/overview', '/apis', '/apis/daily', '/history', '/tasks', '/metadata', '/settings', '/system', '/validations', '/operations']
  for (const path of routes) {
    await page.goto(path)
    await expect(page.locator('h1').first(), path).toBeVisible()
    const frame = page.locator('.route-view')
    const panel = frame.locator(':scope > :first-child:not(.route-skeleton)')
    await expect(panel).toBeVisible()
    const bounds = await frame.boundingBox()
    const box = await panel.boundingBox()
    expect(box!.x, path).toBeCloseTo(bounds!.x, 0)
    expect(box!.width, path).toBeCloseTo(bounds!.width, 0)
    if (path === '/apis') {
      await page.locator('.catalog-topic__trigger').first().click()
      await expect(page.locator('.catalog-section__trigger').first()).toBeVisible()
      await shot(page, 'wide-catalog', false)
    }
    if (path === '/history') {
      await expect(page.locator('.history-page .ant-table-row').first()).toBeVisible()
      await shot(page, 'wide-history', false)
    }
  }
})

test.describe('structure checks', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test.beforeEach(async ({ page }) => {
    await mockApi(page)
  })

  test('breadcrumb for /operations', async ({ page }) => {
    await page.goto('/operations')
    const crumb = page.locator('.header-breadcrumb')
    await expect(crumb).toContainText('数据管理')
    await expect(crumb).toContainText('数据操作历史')
    await expect(crumb).not.toContainText('数据浏览与维护')
  })

  test('no nested main and single rule under settings title', async ({ page }) => {
    for (const path of ['/system', '/validations', '/operations', '/data', '/metadata', '/settings', '/apis']) {
      await page.goto(path)
      await page.waitForTimeout(150)
      expect(await page.locator('main main').count()).toBe(0)
    }
    await page.goto('/settings')
    const border = await page.locator('.page-heading').evaluate((el) => getComputedStyle(el).borderBottomWidth)
    expect(border).toBe('0px')
  })

  test('validation KPI cards close cleanly', async ({ page }) => {
    await page.goto('/validations')
    await page.waitForTimeout(400)
    const cards = page.locator('.validation-coverage > .metric-card')
    await expect(cards).toHaveCount(4)
    const section = page.locator('.validation-coverage')
    const styles = await section.evaluate((el) => {
      const last = el.lastElementChild as HTMLElement
      return { gap: getComputedStyle(el).gap, lastTag: last.className, border: getComputedStyle(el).borderTopWidth, background: getComputedStyle(el).backgroundColor }
    })
    expect(styles.border).toBe('0px')
  })

  test('schedule row actions stay inside the table', async ({ page }) => {
    // Regression guard: the action column used to be 240px wide inside a fixed-layout
    // table, so the delete button was clipped by the cell's overflow:hidden.
    await mockApi(page)
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 })
      await page.goto('/tasks')
      await expect(page.locator('.schedule-table')).toBeVisible()
      await page.waitForTimeout(300)
      const table = await page.locator('.schedule-table').boundingBox()
      const actions = page.locator('.schedule-row-actions').first()
      const box = await actions.boundingBox()
      expect(table).not.toBeNull()
      expect(box).not.toBeNull()
      expect(box!.x + box!.width).toBeLessThanOrEqual(table!.x + table!.width + 1)
      await expect(actions.getByRole('button', { name: /删除任务/ })).toBeVisible()
    }
  })

  test('401 stops the skeleton and shows an auth panel', async ({ page }) => {
    await page.route('**/api/apis', (route) => route.fulfill({ status: 401, body: '' }))
    await page.route('**/api/validations?*', (route) => route.fulfill({ status: 401, body: '' }))
    await page.goto('/validations')
    await expect(page.locator('.state-panel')).toBeVisible()
    expect(await page.locator('.ant-skeleton').count()).toBe(0)
    await expect(page.locator('.auth-banner')).toBeVisible()
    await page.goto('/metadata')
    await expect(page.locator('.state-panel')).toBeVisible()
    expect(await page.locator('.ant-skeleton').count()).toBe(0)
    await shot(page, 'auth-state')
  })
})

test.describe('mobile 390', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

  test.beforeEach(async ({ page }) => {
    await mockApi(page)
  })

  test('square search button and layouts', async ({ page }) => {
    await page.goto('/overview')
    await settle(page)
    const trigger = page.locator('.command-trigger')
    const box = await trigger.boundingBox()
    expect(Math.round(box!.width)).toBe(36)
    expect(Math.round(box!.height)).toBe(36)
    // Icon must still render after the label is hidden.
    await expect(trigger.locator('.anticon')).toBeVisible()
    await shot(page, 'mobile-overview')
    for (const [path, name] of [['/tasks', 'tasks'], ['/validations', 'validations'], ['/settings', 'settings']] as const) {
      await page.goto(path)
      await settle(page)
      await shot(page, `mobile-${name}`)
    }
    await page.goto('/overview')
    await page.locator('.command-trigger').click()
    await expect(page.locator('.command-palette')).toBeVisible()
    await page.waitForTimeout(200)
    await shot(page, 'mobile-palette', false)
  })
})
