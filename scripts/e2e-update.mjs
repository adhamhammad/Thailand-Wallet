// Verifies the in-app "Update" flow and the Auto theme:
// install version A → add data → deploy version B → banner → tap Update →
// app reloads on version B with data intact.
import { execSync, spawn } from 'node:child_process'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')

const root = new URL('..', import.meta.url).pathname
const build = (v) => execSync('npx vite build', { cwd: root, env: { ...process.env, APP_VERSION: v }, stdio: 'ignore' })
const results = []
let failed = false
const check = (n, a, e) => {
  const ok = a === e
  if (!ok) failed = true
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${n}: ${JSON.stringify(a)}${ok ? '' : ` (expected ${JSON.stringify(e)})`}`)
}

build('9.0.0-A')
// plain static server that serves whatever is in dist/ right now
const server = spawn('python3', ['-m', 'http.server', '4195', '--directory', root + 'dist'], { stdio: 'ignore' })
await new Promise((r) => setTimeout(r, 1500))
const URL_ = 'http://localhost:4195/'
const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'dark' })
ctx.setDefaultTimeout(15000)
const page = await ctx.newPage()
try {
  await page.goto(URL_)
  if (!process.env.SKIP_THEME) {
  // Auto theme is the default for new users and follows the phone
  check('Auto theme (phone dark) → forest', await page.evaluate(() => document.documentElement.dataset.theme), 'forest')
  await page.emulateMedia({ colorScheme: 'light' })
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'light')
  check('Auto theme (phone light) → light', await page.evaluate(() => document.documentElement.dataset.theme), 'light')
  await page.emulateMedia({ colorScheme: 'dark' })

  }
  await page.getByLabel('Starting USD cash').fill('500')
  await page.getByRole('button', { name: 'Start my trip' }).click()
  await page.getByTestId('bal-usd-cash').waitFor()
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await page.getByTestId('bal-usd-cash').waitFor()
  check('Controlled by SW (version A)', await page.evaluate(() => !!navigator.serviceWorker.controller), true)
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Settings' }).click()
  check('Running version A', await page.getByText(/9\.0\.0-A/).count(), 1)
  if (!process.env.SKIP_THEME) check('Settings defaults to Auto theme', await page.getByRole('radio', { name: 'Auto' }).getAttribute('aria-checked'), 'true')

  // ---- deploy version B, app checks for updates
  build('9.0.0-B')
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.update())
  await page.getByText('A new version is ready').waitFor()
  check('Update banner shown', true, true)
  await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'Update', exact: true }).click()])
  await page.getByRole('navigation', { name: 'Main' }).waitFor()
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Settings' }).click()
  check('Now running version B', await page.getByText(/9\.0\.0-B/).count(), 1)
  check('Banner gone after update', await page.getByText('A new version is ready').count(), 0)
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Home' }).click()
  check('Data intact after update', (await page.getByTestId('bal-usd-cash').textContent()).trim(), '$500.00')
} catch (e) {
  failed = true
  results.push('FAIL  exception: ' + e.message.split('\n')[0])
} finally {
  await browser.close()
  server.kill()
  build(process.env.npm_package_version || '') // restore normal build
  console.log(results.join('\n'))
  if (failed) process.exitCode = 1
}
