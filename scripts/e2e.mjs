// End-to-end test of the PRODUCTION build in a real browser (Chromium via Playwright).
// Covers: onboarding, exchange, expenses, top-up, delete, edit, persistence across
// app restarts, offline use via the service worker, and backup export/reset/restore.
//
// Usage: npm run build && npm run e2e   (optionally E2E_URL=https://... to test a live deploy)
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright')

const SHOTS = process.env.SHOTS_DIR || new URL('../e2e-shots/', import.meta.url).pathname
mkdirSync(SHOTS, { recursive: true })
const PORT = 4179
let server
let URL_ = process.env.E2E_URL
if (!URL_) {
  server = spawn(process.execPath, [new URL('../node_modules/vite/bin/vite.js', import.meta.url).pathname, 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'pipe' })
  URL_ = `http://localhost:${PORT}/`
  await new Promise((res, rej) => {
    server.stdout.on('data', (d) => d.toString().includes('localhost') && res())
    server.on('exit', rej)
    setTimeout(res, 8000)
  })
}

let passed = 0
const results = []
function check(name, actual, expected) {
  if (process.env.E2E_VERBOSE) console.log(name, actual)
  const ok = actual === expected
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${JSON.stringify(actual)}${ok ? '' : ` (expected ${JSON.stringify(expected)})`}`)
  if (ok) passed++
  else process.exitCode = 1
}

const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, acceptDownloads: true, colorScheme: 'dark' })
context.setDefaultTimeout(10000)
let page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))

const bal = async (p = page) => ({
  thb: (await p.getByTestId('bal-thb').textContent()).trim(),
  usdCash: (await p.getByTestId('bal-usd-cash').textContent()).trim(),
  usdCard: (await p.getByTestId('bal-usd-card').textContent()).trim(),
})
const nav = (name, p = page) => p.getByRole('navigation', { name: 'Main' }).getByRole('button', { name }).click()
const dialog = (p = page) => p.getByRole('dialog').last()

try {
  await page.goto(URL_)
  // ---- TEST 1: onboarding
  await page.getByLabel('Starting USD cash').fill('1500')
  await page.getByLabel('Starting USD card balance').fill('1000')
  await page.getByRole('button', { name: 'Start my trip' }).click()
  await page.getByTestId('bal-thb').waitFor()
  let b = await bal()
  check('T1 USD cash', b.usdCash, '$1,500.00')
  check('T1 USD card', b.usdCard, '$1,000.00')
  check('T1 THB cash', b.thb, '฿0')
  await page.screenshot({ path: SHOTS + '01-home-empty.png' })

  // ---- TEST 2: exchange
  await page.getByRole('button', { name: 'Exchange USD' }).click()
  await dialog().getByLabel('USD exchanged').fill('300')
  await dialog().getByLabel('Rate (THB per USD)').fill('33.50')
  await dialog().getByLabel('Fee (THB, optional)').fill('50')
  const preview = await dialog().getByText('Preview · You receive').locator('xpath=following-sibling::div[1]').textContent()
  check('T2 preview THB received', preview.trim(), '฿10,000')
  await page.screenshot({ path: SHOTS + '02-exchange.png' })
  await dialog().getByRole('button', { name: 'Confirm exchange' }).click()
  await dialog().waitFor({ state: 'detached' })
  b = await bal()
  check('T2 USD cash', b.usdCash, '$1,200.00')
  check('T2 THB cash', b.thb, '฿10,000')

  // ---- TEST 3: cash expense
  const t0 = Date.now()
  await page.getByRole('button', { name: 'Add Expense' }).click()
  await dialog().getByLabel('Amount (THB)').fill('650')
  await dialog().getByRole('radio', { name: /Cash/ }).click()
  await dialog().getByRole('button', { name: 'Food' }).click()
  await dialog().getByLabel('Description (optional)').fill('Dinner')
  await dialog().getByRole('button', { name: 'Save expense' }).click()
  await dialog().waitFor({ state: 'detached' })
  results.push(`INFO  cash expense entry took ${Date.now() - t0} ms of automated input`)
  check('T3 THB cash', (await bal()).thb, '฿9,350')

  // ---- TEST 4: card expense
  await page.getByRole('button', { name: 'Add Expense' }).click()
  await dialog().getByLabel('Amount (THB)').fill('3350')
  await dialog().getByRole('radio', { name: /Card/ }).click()
  await dialog().getByRole('button', { name: 'Shopping' }).click()
  await dialog().getByLabel('Rate (THB per USD)').fill('33.50')
  check('T4 estimate shown', await dialog().getByText('Estimate $100.00').count(), 1)
  await page.screenshot({ path: SHOTS + '03-expense-card.png' })
  await dialog().getByRole('button', { name: 'Save expense' }).click()
  await dialog().waitFor({ state: 'detached' })
  b = await bal()
  check('T4 USD card', b.usdCard, '$900.00')
  check('T4 THB cash unchanged', b.thb, '฿9,350')

  // ---- TEST 5: extra $260 (GBP exchanged) added to starting cash in Settings
  check('No separate "Add USD Cash" action', await page.getByRole('button', { name: 'Add USD Cash' }).count(), 0)
  await nav('Settings')
  await page.getByRole('button', { name: /Starting balances/ }).click()
  await dialog().getByLabel('USD cash').fill('1760')
  await dialog().getByRole('button', { name: 'Save' }).click()
  await dialog().waitFor({ state: 'detached' })
  await nav('Home')
  check('T5 USD cash', (await bal()).usdCash, '$1,460.00')

  // Negative-balance guard in the UI
  await page.getByRole('button', { name: 'Add Expense' }).click()
  await dialog().getByLabel('Amount (THB)').fill('999999')
  await dialog().getByRole('radio', { name: /Cash/ }).click()
  await dialog().getByRole('button', { name: 'Food' }).click()
  check('Guard: overspend message', await dialog().getByText(/Not enough THB Cash/).count(), 1)
  check('Guard: save disabled', await dialog().getByRole('button', { name: 'Save expense' }).isDisabled(), true)
  await dialog().getByRole('button', { name: 'Close' }).click()

  await page.screenshot({ path: SHOTS + '04-home.png', fullPage: true })

  // ---- TEST 6: delete dinner
  await nav('Transactions')
  await page.getByRole('button', { name: /Dinner/ }).click()
  await page.screenshot({ path: SHOTS + '05-detail.png' })
  await dialog().getByRole('button', { name: 'Delete' }).click()
  await dialog().getByRole('button', { name: 'Delete' }).click()
  await page.getByText('Transaction deleted').waitFor()
  await nav('Home')
  check('T6 THB cash after delete', (await bal()).thb, '฿10,000')

  // ---- TEST 9: edit historical transaction (card ฿3,350 -> ฿6,700)
  await nav('Transactions')
  await page.getByRole('button', { name: /Shopping/ }).first().click()
  await dialog().getByRole('button', { name: 'Edit' }).click()
  await dialog().getByLabel('Amount (THB)').fill('6700')
  await dialog().getByRole('button', { name: 'Save changes' }).click()
  await dialog().waitFor({ state: 'detached' })
  await nav('Home')
  b = await bal()
  check('T9 USD card after edit (1000-200)', b.usdCard, '$800.00')
  // edit back to the original value - must return to exactly $900
  await nav('Transactions')
  await page.getByRole('button', { name: /Shopping/ }).first().click()
  await dialog().getByRole('button', { name: 'Edit' }).click()
  await dialog().getByLabel('Amount (THB)').fill('3350')
  await dialog().getByRole('button', { name: 'Save changes' }).click()
  await dialog().waitFor({ state: 'detached' })
  await page.screenshot({ path: SHOTS + '06-transactions.png', fullPage: true })
  await nav('Home')
  b = await bal()
  check('T9 USD card after edit back', b.usdCard, '$900.00')
  check('T9 other wallets untouched', `${b.usdCash} ${b.thb}`, '$1,460.00 ฿10,000')

  // ---- TEST 7: persistence - close the app (page) entirely and reopen
  const before = await bal()
  await page.close()
  page = await context.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(URL_)
  await page.getByTestId('bal-thb').waitFor()
  const after = await bal()
  check('T7 balances identical after reopen', JSON.stringify(after), JSON.stringify(before))
  await nav('Transactions')
  check('T7 transactions after reopen', await page.getByText(/^2 transactions/).count(), 1)
  await nav('Home')

  // ---- Service worker + manifest
  const swState = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready
    return reg.active?.state
  })
  check('Service worker active', swState, 'activated')
  const manifest = await page.evaluate(async () => {
    const href = document.querySelector('link[rel="manifest"]')?.getAttribute('href')
    const m = await (await fetch(href)).json()
    return `${m.name}|${m.display}|${m.icons.length}`
  })
  check('Manifest', manifest, 'Thailand Wallet|standalone|3')
  await page.reload() // make sure the page is controlled by the SW
  await page.getByTestId('bal-thb').waitFor()
  check('Page controlled by SW', await page.evaluate(() => !!navigator.serviceWorker.controller), true)

  // ---- TEST 8: offline - disconnect, close, reopen, record transactions
  await context.setOffline(true)
  await page.close()
  page = await context.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(URL_)
  await page.getByTestId('bal-thb').waitFor()
  check('T8 app opens offline', (await bal()).thb, '฿10,000')
  await page.getByRole('button', { name: 'Add Expense' }).click()
  await dialog().getByLabel('Amount (THB)').fill('120')
  await dialog().getByRole('radio', { name: /Cash/ }).click()
  await dialog().getByRole('button', { name: 'Transport' }).click()
  await dialog().getByLabel('Description (optional)').fill('Tuk-tuk (offline)')
  await dialog().getByRole('button', { name: 'Save expense' }).click()
  await dialog().waitFor({ state: 'detached' })
  check('T8 offline expense recorded', (await bal()).thb, '฿9,880')
  await page.getByRole('button', { name: 'Exchange USD' }).click()
  await dialog().getByLabel('USD exchanged').fill('100')
  await dialog().getByLabel('Rate (THB per USD)').fill('34')
  await dialog().getByRole('button', { name: 'Confirm exchange' }).click()
  await dialog().waitFor({ state: 'detached' })
  check('T8 offline exchange recorded', (await bal()).thb, '฿13,280')
  await nav('Analytics')
  await page.getByText('Daily spending').waitFor()
  check('Analytics loads offline', await page.getByText('Weighted avg rate').count(), 1)
  await page.screenshot({ path: SHOTS + '07-analytics.png', fullPage: true })
  await nav('Home')
  await page.reload()
  await page.getByTestId('bal-thb').waitFor()
  check('T8 offline data persists after reload', (await bal()).thb, '฿13,280')
  await context.setOffline(false)

  // ---- TEST 10: backup -> reset -> restore
  const snapshot = await bal()
  await nav('Settings')
  await page.screenshot({ path: SHOTS + '08-settings.png', fullPage: true })
  const dlPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: /Export backup/ }).click()
  const dl = await dlPromise
  const backupPath = SHOTS + 'backup.json'
  await dl.saveAs(backupPath)
  const backup = JSON.parse(readFileSync(backupPath, 'utf8'))
  check('T10 backup has 4 transactions', backup.transactions.length, 4)
  const csvPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: /Export CSV/ }).click()
  const csv = await csvPromise
  await csv.saveAs(SHOTS + 'transactions.csv')
  check('CSV rows', readFileSync(SHOTS + 'transactions.csv', 'utf8').trim().split('\n').length, 5)

  await page.getByRole('button', { name: 'Reset application' }).click()
  check('Reset requires confirmation', await dialog().getByRole('button', { name: 'Erase all data' }).isDisabled(), true)
  await dialog().getByLabel('Type RESET to confirm').fill('RESET')
  await dialog().getByRole('button', { name: 'Erase all data' }).click()
  await page.getByRole('button', { name: 'Start my trip' }).waitFor()
  check('T10 app cleared (onboarding shown)', await page.getByText('Welcome to').count(), 1)
  await page.locator('input[type=file]').setInputFiles(backupPath)
  await page.getByTestId('bal-thb').waitFor()
  check('T10 balances restored', JSON.stringify(await bal()), JSON.stringify(snapshot))
  await nav('Transactions')
  check('T10 transactions restored', await page.getByText(/^4 transactions/).count(), 1)

  // ---- Home currency: start fresh with EUR
  await nav('Settings')
  await page.getByRole('button', { name: 'Reset application' }).click()
  await dialog().getByLabel('Type RESET to confirm').fill('RESET')
  await dialog().getByRole('button', { name: 'Erase all data' }).click()
  await page.getByLabel('Home currency').selectOption('EUR')
  await page.getByLabel('Starting EUR cash').fill('800')
  await page.getByLabel('Starting EUR card balance').fill('400')
  await page.getByLabel('Typical exchange rate').fill('38')
  await page.getByRole('button', { name: 'Start my trip' }).click()
  await page.getByTestId('bal-thb').waitFor()
  b = await bal()
  check('EUR cash shown in euros', b.usdCash, '€800.00')
  check('EUR wallet label', await page.getByText(/€\s*EUR Cash/).count(), 1)
  await page.getByRole('button', { name: 'Exchange EUR' }).click()
  await dialog().getByLabel('EUR exchanged').fill('100')
  await dialog().getByRole('button', { name: 'Confirm exchange' }).click()
  await dialog().waitFor({ state: 'detached' })
  b = await bal()
  check('EUR exchange', `${b.usdCash} ${b.thb}`, '€700.00 ฿3,800')
  await page.screenshot({ path: SHOTS + '09-home-eur.png' })

  check('No uncaught page errors', errors.join(' | '), '')
} catch (e) {
  results.push('FAIL  exception: ' + e.message)
  await page.screenshot({ path: SHOTS + 'failure.png' }).catch(() => {})
  process.exitCode = 1
} finally {
  await browser.close()
  server?.kill()
  console.log(results.join('\n'))
  console.log(`\n${passed} checks passed${process.exitCode ? ' — FAILURES PRESENT' : ''}`)
}
