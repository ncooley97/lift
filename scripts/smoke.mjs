// Smoke test against the live app, through Cloudflare Access with the
// "claude-tests" service token. Calls act as the test lifter, never a real one.
//
//   CF_ACCESS_CLIENT_ID=... CF_ACCESS_CLIENT_SECRET=... npm run smoke
//
// Optional: LIFT_URL (default https://lift.ncooley97.workers.dev).
// Needs Playwright with Chromium installed (cloud sessions have it).
import { createRequire } from 'node:module'

const base = process.env.LIFT_URL ?? 'https://lift.ncooley97.workers.dev'
const id = process.env.CF_ACCESS_CLIENT_ID
const secret = process.env.CF_ACCESS_CLIENT_SECRET
if (!id || !secret) {
  console.error('Set CF_ACCESS_CLIENT_ID and CF_ACCESS_CLIENT_SECRET.')
  process.exit(2)
}
const headers = { 'CF-Access-Client-Id': id, 'CF-Access-Client-Secret': secret }
const TEST_LIFTER_EMAIL = 'claude-tests@lift.invalid'

let failed = 0
async function check(name, fn) {
  try {
    await fn()
    console.log(`ok    ${name}`)
  } catch (err) {
    failed++
    console.log(`FAIL  ${name}: ${err.message}`)
  }
}
function expect(cond, msg) {
  if (!cond) throw new Error(msg)
}

async function get(path, init = {}) {
  return fetch(new URL(path, base), { redirect: 'manual', ...init })
}

await check('Access blocks requests without credentials', async () => {
  const res = await get('/api/me')
  expect(res.status === 302 || res.status === 403, `got ${res.status}`)
})

await check('/api/me returns the test lifter', async () => {
  const res = await get('/api/me', { headers })
  expect(res.status === 200, `got ${res.status}`)
  const body = await res.json()
  expect(body.email === TEST_LIFTER_EMAIL, `got ${JSON.stringify(body)}`)
})

await check('/api/health reaches the database', async () => {
  const res = await get('/api/health', { headers })
  const body = await res.json()
  expect(body.ok && body.db, `got ${JSON.stringify(body)}`)
})

await check('/api/auth/login redirects into the app', async () => {
  const res = await get('/api/auth/login', { headers })
  expect(res.status === 302, `got ${res.status}`)
  expect(new URL(res.headers.get('location'), base).pathname === '/', `to ${res.headers.get('location')}`)
})

await check('first launch, Settings, then the Exercises tab', async () => {
  const { chromium } = createRequire(import.meta.url)('playwright')
  const browser = await chromium.launch()
  try {
    const context = await browser.newContext({ extraHTTPHeaders: headers, viewport: { width: 390, height: 844 } })
    const page = await context.newPage()
    await page.goto(base)
    await page.getByText(`Signed in as ${TEST_LIFTER_EMAIL}`).waitFor({ timeout: 15000 })
    await page.getByPlaceholder('Your name').fill('Smoke Test')
    await page.getByRole('button', { name: 'Continue' }).click()
    await page.getByRole('heading', { name: 'Today' }).waitFor()
    expect((await page.getByRole('status').count()) === 0, 'signed-out banner showed')
    await page.getByRole('link', { name: 'Settings' }).click()
    await page.getByText(TEST_LIFTER_EMAIL).waitFor()
    if (process.env.SMOKE_SCREENSHOT) await page.screenshot({ path: process.env.SMOKE_SCREENSHOT })

    // Exercises tab: add, the same-name guard, the near-duplicate warning.
    // Data lives in this fresh browser's IndexedDB only, so nothing persists.
    await page.getByRole('link', { name: 'Exercises' }).click()
    await page.getByRole('heading', { name: 'Exercises' }).waitFor()
    const add = async (name) => {
      await page.getByRole('button', { name: '+ New exercise' }).click()
      await page.getByLabel('Exercise name').fill(name)
    }
    await add('Seated DB Shoulder Press')
    await page.getByRole('button', { name: 'Create “Seated DB Shoulder Press”' }).click()
    await page.getByRole('list', { name: 'Exercises' }).getByText('Seated DB Shoulder Press', { exact: true }).waitFor()
    await add('seated dumbbell shoulder presses')
    await page.getByRole('button', { name: 'Open “Seated DB Shoulder Press”' }).click()
    await page.getByText('Already in your list').waitFor()
    await page.getByRole('button', { name: 'Close' }).click()
    await add('Seated DB shoulder raise')
    await page.getByRole('button', { name: 'Create “Seated DB shoulder raise”' }).click()
    await page.getByText('Looks like Seated DB Shoulder Press').waitFor()
    await page.getByRole('button', { name: 'Create “Seated DB shoulder raise” anyway' }).click()
    await page.getByRole('list', { name: 'Exercises' }).getByText('Seated DB shoulder raise', { exact: true }).waitFor()
    expect((await page.getByText(/^Looks like/).count()) === 2, 'near-duplicate pair not flagged')
    if (process.env.SMOKE_SCREENSHOT) {
      await page.screenshot({ path: process.env.SMOKE_SCREENSHOT.replace(/(\.png)?$/, '-exercises.png') })
    }
  } finally {
    await browser.close()
  }
})

console.log(failed ? `\n${failed} check(s) failed against ${base}` : `\nAll checks passed against ${base}`)
process.exit(failed ? 1 : 0)
