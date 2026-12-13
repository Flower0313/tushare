import { expect, test } from '@playwright/test'

test.skip(!process.env.E2E_MARKET_PREVIEW, '需要真实 Tushare 连接和 stock_basic 数据')

for (const api of ['daily', 'daily_basic', 'pro_bar', 'income']) {
  test(`从总览打开并预览 ${api}`, async ({ page }) => {
    await page.goto('/overview')
    await page.locator(`.core-feeds a[href="/apis/${api}"]`).click()
    await page.getByRole('button', { name: '运行接口' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.locator('#params_ts_code').click()
    await page.getByText('000001.SZ · 平安银行', { exact: true }).last().click()
    await page.keyboard.press('Escape')
    const report = api === 'income'
    const date = dialog.locator(report ? '#params_period' : '#params_trade_date')
    await date.fill(report ? '2023-12-31' : '2024-09-27')
    await date.press('Enter')
    if (api === 'pro_bar') {
      await dialog.locator('#params_adj').click()
      await page.locator('.ant-select-item-option').getByText('qfq', { exact: true }).click()
    }
    const pending = page.waitForResponse(response => response.url().endsWith(`/api/apis/${api}/preview`))
    await dialog.getByRole('button', { name: '预览数据' }).click()
    const result = await pending
    expect(result.status()).toBe(200)
    const { rows } = await result.json()
    expect(rows.length).toBeGreaterThan(0)
    expect(rows[0].ts_code).toBe('000001.SZ')
    expect(report ? rows[0].end_date : rows[0].trade_date).toBe(report ? '20231231' : '20240927')
    await expect(dialog.locator('.preview-result')).toContainText('000001.SZ')
  })
}
