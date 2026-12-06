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

// Sync, as the test lifter only: every request carries the service token, so
// the Worker scopes it to TEST_LIFTER_EMAIL whatever the body says.
const syncHeaders = { ...headers, 'Lift-Lifter': TEST_LIFTER_EMAIL }
async function pullAll(since = 0) {
  const records = []
  for (;;) {
    const res = await get(`/api/sync/pull?since=${since}`, { headers: syncHeaders })
    expect(res.status === 200, `pull got ${res.status}`)
    const page = await res.json()
    records.push(...page.records)
    since = page.cursor
    if (!page.more) return { records, cursor: since }
  }
}
async function push(records) {
  const res = await get('/api/sync/push', {
    method: 'POST',
    headers: { ...syncHeaders, 'Content-Type': 'application/json' },
    body: JSON.stringify({ records }),
  })
  expect(res.status === 200, `push got ${res.status}: ${await res.text()}`)
}

await check('sync: push then pull a record, then its tombstone', async () => {
  const { cursor } = await pullAll()
  const id = `smoke-${crypto.randomUUID()}`
  const record = { id, name: 'Smoke sync', updatedAt: Date.now(), deleted: false, fromNextVersion: { kept: true } }
  await push([{ table: 'exercises', record }])
  let after = await pullAll(cursor)
  let mine = after.records.filter((r) => r.record.id === id)
  expect(mine.length === 1 && JSON.stringify(mine[0].record) === JSON.stringify(record), `pulled ${JSON.stringify(mine)}`)

  // An older write loses (last-write-wins), then the tombstone wins.
  await push([{ table: 'exercises', record: { ...record, name: 'Stale', updatedAt: record.updatedAt - 1000 } }])
  expect((await pullAll(after.cursor)).records.every((r) => r.record.id !== id), 'stale write applied')
  const tombstone = { ...record, updatedAt: record.updatedAt + 1, deleted: true }
  await push([{ table: 'exercises', record: tombstone }])
  mine = (await pullAll(after.cursor)).records.filter((r) => r.record.id === id)
  expect(mine.length === 1 && mine[0].record.deleted === true, `pulled ${JSON.stringify(mine)}`)
})

await check('sync: refuses another lifter, an unknown table, and a missing lifter header', async () => {
  let res = await get('/api/sync/pull?since=0', { headers: { ...headers, 'Lift-Lifter': 'someone@lift.invalid' } })
  expect(res.status === 409, `wrong lifter got ${res.status}`)
  res = await get('/api/sync/pull?since=0', { headers })
  expect(res.status === 400, `no lifter header got ${res.status}`)
  res = await get('/api/sync/push', {
    method: 'POST',
    headers: { ...syncHeaders, 'Content-Type': 'application/json' },
    body: JSON.stringify({ records: [{ table: 'lifters', record: { id: 'x', updatedAt: 1, deleted: false } }] }),
  })
  expect(res.status === 400, `unknown table got ${res.status}`)
})

await check('sync: a second device pulls the Profile and skips naming', async () => {
  const { chromium } = createRequire(import.meta.url)('playwright')
  const browser = await chromium.launch()
  try {
    const open = async () => {
      const context = await browser.newContext({ extraHTTPHeaders: headers, viewport: { width: 390, height: 844 } })
      const page = await context.newPage()
      await page.goto(base)
      return page
    }
    // Device one: name the test lifter if no earlier run has, then sync.
    const one = await open()
    const name = one.getByPlaceholder('Your name')
    const today = one.getByRole('heading', { name: 'Today' })
    await name.or(today).waitFor({ timeout: 15000 })
    if (await name.isVisible()) {
      await name.fill('Smoke Test')
      await one.getByRole('button', { name: 'Continue' }).click()
    }
    await today.waitFor()
    await one.getByRole('link', { name: 'Settings' }).click()
    await one.getByRole('button', { name: 'Sync now' }).click()
    await one.locator('.sync-facts').filter({ hasText: 'Pending changes0' }).waitFor({ timeout: 15000 })

    // Device two: a fresh browser goes straight to Today.
    const two = await open()
    await two.getByRole('heading', { name: 'Today' }).waitFor({ timeout: 15000 })
    expect(!(await two.getByPlaceholder('Your name').isVisible()), 'second device asked for a name')
  } finally {
    await browser.close()
  }
})

await check('first launch, Settings, then the Exercises tab', async () => {
  const { chromium } = createRequire(import.meta.url)('playwright')
  const browser = await chromium.launch()
  try {
    const context = await browser.newContext({ extraHTTPHeaders: headers, viewport: { width: 390, height: 844 } })
    // Sync stays off here, so this browser starts empty and nothing it
    // makes reaches the server (it fails as if offline).
    await context.route('**/api/sync/**', (route) => route.abort())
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
