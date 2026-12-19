// Run against a local preview or a deployed Pages build via ZOO_URL.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { habitats } from '../src/simulation.js'

const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
const url = process.env.ZOO_URL || 'http://localhost:4173/'
const errors = []
const models = new Set()
try {
  const page = await browser.newPage({ viewport: { width: 1120, height: 740 }, hasTouch: true })
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
    if (r.ok() && r.url().endsWith('.glb')) models.add(r.url())
  })
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('#loading', { state: 'hidden', timeout: 60000 })
  assert.equal(await page.locator('#error').isVisible(), false, errors.join('\n'))
  await page.click('#sound')
  await page.click('#play')
  await page.click('#feed')
  await page.getByRole('button', { name: 'Chicken', exact: true }).click()
  for (const state of ['Chasing', 'Death roll', 'Floating']) {
    await page.waitForFunction((s) => document.querySelector('#species').textContent === s, state, {
      timeout: 40000,
    })
    console.log('Crocodile', state)
  }
  await page.keyboard.press('c')
  await page.keyboard.press('e')
  await page.click('#sound')
  // Return to a known heading, then walk in both directions across the boundary.
  await page.click('#next')
  await page.click('#prev')
  for (const [key, index] of [
    ['d', 1],
    ['a', 0],
  ]) {
    await page.keyboard.down('Shift')
    await page.keyboard.down(key)
    await page.waitForFunction(
      (name) => document.querySelector('h1').textContent === name,
      habitats[index].name
    )
    await page.keyboard.up(key)
    await page.keyboard.up('Shift')
  }
  await page.setViewportSize({ width: 390, height: 844 })
  for (const [i, h] of habitats.entries()) {
    await page.tap('#map')
    await page.locator('#stops button').nth(i).tap()
    await page.waitForSelector('#play:enabled')
    assert.equal(await page.locator('h1').textContent(), h.name)
    await page.tap('#play')
    await page.tap('#feed')
    const options = page.locator('#foods button')
    assert.deepEqual(await options.allTextContents(), h.food)
    const rect = await page.locator('#foods').boundingBox()
    assert.ok(rect.x >= 0 && rect.x + rect.width <= 390, h.name + ' menu offscreen')
    await options.first().tap()
    await page.waitForSelector('#feed:disabled', { timeout: 5000 })
    await page.tap('#leave')
    console.log(h.name, 'loaded and playable')
  }
  assert.equal(models.size, 6)
  assert.deepEqual(errors, [])
  console.log('Tour passed', url)
} finally {
  await browser.close()
}
