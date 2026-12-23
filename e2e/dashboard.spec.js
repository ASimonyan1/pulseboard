import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'

test('recalculating a rule retains exclusions, then reload and undo restore budgets', async ({
  page,
}) => {
  await page.goto('./#/rules')
  await expect(page.getByRole('checkbox')).toHaveCount(2)
  await page.getByRole('checkbox', { name: /Тренажёры/ }).uncheck()
  await page.getByLabel('Снизить на, %').fill('20')
  await expect(page.getByRole('checkbox', { name: /Тренажёры/ })).not.toBeChecked()
  await page.getByRole('button', { name: 'Применить изменения (1)' }).click()
  await page.getByText('К истории').click()
  await expect(page.locator('.change')).toHaveCount(1)
  await page.reload()
  await expect(page.locator('.diff')).toContainText('6 800 ₽')
  await page.getByRole('button', { name: 'Отменить' }).click()
  await expect(page.getByText('История пока пуста')).toBeVisible()
  await page.getByRole('link', { name: 'Кампании', exact: true }).click()
  await expect(page.getByRole('row').filter({ hasText: 'Городские рюкзаки' })).toContainText('8 500 ₽')
})

test('chart keyboard, time window, channel navigation, editor and CSV snapshot', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: /Клики/ }).first().click()
  await expect(page.getByText('Клики по дням')).toBeVisible()
  const slider = page.getByRole('slider')
  await slider.press('Home')
  await expect(page.locator('.trend__tooltip')).toBeVisible()
  await slider.press('Escape')
  await page.getByLabel('Период отчёта').selectOption('7')
  await page.getByRole('link', { name: /РСЯ/ }).click()
  await expect(page.locator('tbody tr')).toHaveCount(2)
  await page.getByRole('button', { name: 'Изменить Городские рюкзаки', exact: true }).click()
  await page.getByLabel('Дневной лимит, ₽').fill('80')
  await expect(page.getByText('Сохранить', { exact: true })).toBeDisabled()
  await page.getByLabel('Дневной лимит, ₽').fill('5300')
  await page.getByLabel('Кампания активна').uncheck()
  await page.getByText('Сохранить', { exact: true }).click()
  await page.getByLabel('Статус', { exact: true }).selectOption('paused')
  await expect(page.locator('tbody tr')).toHaveCount(1)
  const file = page.waitForEvent('download')
  await page.getByRole('button', { name: /Экспорт/ }).click()
  const download = await file
  expect(download.suggestedFilename()).toBe('gravity-7-days.csv')
  const content = await readFile(await download.path(), 'utf8')
  expect(content.split('\r\n')).toHaveLength(10)
  expect(content).toContain('"Городские рюкзаки";"РСЯ";"На паузе";5300;')
})

test('failed data fetch can be retried', async ({ page }) => {
  let first = true
  await page.route('**/campaigns.json', (route) => {
    if (first) {
      first = false
      return route.fulfill({ status: 503, body: 'Unavailable' })
    }
    return route.continue()
  })
  await page.goto('./')
  await page.getByRole('button', { name: 'Повторить' }).click()
  await expect(page.getByText('Расходы по дням')).toBeVisible()
})

test('narrow viewport, rules with pause and history', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 702 })
  await page.goto('./')
  for (const route of ['Обзор', 'Кампании', 'Автоправила', 'История']) {
    await page.getByRole('navigation').getByRole('link', { name: route }).click()
    if (route === 'Автоправила') {
      await page.getByLabel('Действие', { exact: true }).selectOption('pause')
      await page.getByRole('button', { name: /Применить изменения/ }).click()
      await expect(page.getByText('Изменения применены')).toBeVisible()
    }
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(route)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  }
  await expect(page.locator('.change')).toHaveCount(2)
})
