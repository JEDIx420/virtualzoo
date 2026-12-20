// Exercise a phone-sized WebGL context, including the two paths where the
// browser can stop a tour even though all the files are present on Pages.
import assert from 'node:assert/strict'
import { chromium, webkit, devices } from 'playwright'
import { mapPages } from '../src/park.js'
import { habitats } from '../src/simulation.js'

const url = process.env.ZOO_URL || 'http://localhost:4173/'
const browser = process.env.WEBKIT
  ? await webkit.launch({ executablePath: process.env.WEBKIT_PATH })
  : await chromium.launch({
      channel: process.env.CHROME_CHANNEL || 'chrome',
      args: ['--enable-unsafe-swiftshader'],
    })
try {
  const page = await browser.newPage({ ...devices['iPhone 13'] })
  const failures = []
  page.on('pageerror', (e) => failures.push(e.message))
  page.on('crash', () => failures.push('The tab crashed'))
  page.on('console', (m) => {
    if (m.type() === 'error' && !/Failed to load resource|context lost/i.test(m.text()))
      failures.push(m.text())
  })
  const start = Math.max(
    0,
    habitats.findIndex((h) => h.butterfly)
  )
  const artwork = habitats[start].mapArt
  let artAttempts = 0
  await page.route('**/' + artwork + '*', (route) => {
    if (++artAttempts === 1)
      return route.fulfill({ status: 503, contentType: 'text/plain', body: 'Service unavailable' })
    return route.continue()
  })
  let attempts = 0
  const failed = new Set()
  await page.route(/\/mobile\/animals\/[^/?]+\.glb(?:\?.*)?$/, (route) => {
    const file = route.request().url()
    if (!failed.size) failed.add(file)
    if (failed.has(file) && ++attempts === 1) return route.abort()
    return route.continue()
  })
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    window.denied = 0
    window.pixels = 0
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (type === '2d') {
        // Refuse all but the first 16 MiB of placards and foliage.
        const size = this.width * this.height
        if (window.pixels + size > 4 * 1024 ** 2) {
          window.denied++
          return null
        }
        window.pixels += size
      }
      return original.call(this, type, ...args)
    }
  })
  async function enter(recovering = false) {
    await page.waitForSelector('#continue:visible,#error:visible', { timeout: 120000 })
    assert.equal(await page.isVisible('#error'), false, failures.join('\n'))
    assert.equal(await page.textContent('#percent'), '100%')
    await page.tap('#continue')
    const first = recovering ? 0 : start
    if (habitats.length > 1) {
      const zone = mapPages(habitats).findIndex((page) => page.indices.includes(first))
      await page.tap('#entrance [data-zone="' + zone + '"]')
      await page.tap('#entrance [data-visit="' + first + '"]')
    }
    await page.waitForSelector('#loading', { state: 'hidden' })
    assert.equal(await page.textContent('h1'), habitats[first].name)
    assert.equal(await page.evaluate(() => sessionStorage.getItem('zoo:starting')), null)
    const size = await page.evaluate(() => {
      const canvas = document.getElementById('view')
      return canvas.width * canvas.height
    })
    assert.ok(size > 0 && size <= 880000)
    return size
  }
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  const normal = await enter()
  assert.ok(attempts >= 2, 'An interrupted mobile model request should retry')
  assert.ok(await page.evaluate(() => window.denied > 0), 'Exercise the canvas fallback')
  await page.tap('#learn')
  await page.locator('#specimen').evaluate((img) => img.decode())
  assert.ok(artAttempts >= 2, 'Retry an interrupted illustration download')
  const image = await page.locator('#specimen').evaluate((img) => new URL(img.src).pathname)
  assert.equal(
    image,
    new URL(artwork, page.url()).pathname,
    'The field guide should recover the correct artwork'
  )
  const note = await page.textContent('#feature')
  await page.tap('#nextNote')
  assert.notEqual(await page.textContent('#feature'), note)
  await page.tap('#close')
  console.log('Phone loader, interrupted download, refused canvases and illustrated guide passed')

  const reload = page.waitForURL((u) => u.searchParams.get('quality') === 'lite', {
    waitUntil: 'domcontentloaded',
  })
  await page.evaluate(() => {
    document.getElementById('view').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()
  })
  await reload
  const light = await enter(true)
  assert.ok(light < normal && light <= 440000)
  // Exercise the touch buttons themselves after a graphics restart.
  await page.tap('#camera')
  await page.locator('#cameraList button').nth(4).tap()
  for (const h of habitats) {
    assert.equal(await page.textContent('h1'), h.name)
    assert.equal(await page.textContent('#camera span'), 'Overhead', h.name)
    await page.tap('#next')
  }
  assert.equal(await page.textContent('#camera span'), 'Overhead')
  await page.tap('#prev')
  assert.equal(await page.textContent('h1'), habitats.at(-1).name)
  assert.equal(await page.textContent('#camera span'), 'Overhead')
  assert.equal(await page.evaluate(() => document.getElementById('view').getContext('webgl2').getError()), 0)
  console.log(
    'Recovered from WebGL context loss and visited',
    habitats.length,
    'habitats in lighter graphics'
  )

  // Reopen the main URL in the same tab with an incomplete startup marker.
  await page.evaluate(() => sessionStorage.setItem('zoo:starting', String(Date.now())))
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  assert.equal(await enter(), light)
  assert.deepEqual(failures, [])
  console.log('Interrupted startup reopened in lighter graphics')
} finally {
  await browser.close()
}
