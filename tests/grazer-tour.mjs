// Run on the production preview or Pages without access to simulation hooks.
// Set ZOO_FRAMES to capture the actual gameplay for a side-by-side review.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { habitats } from '../src/simulation.js'
import { mapPages } from '../src/park.js'

const url = process.env.ZOO_URL || 'http://localhost:4173/'
const frames = process.env.ZOO_FRAMES
if (frames) await mkdir(frames, { recursive: true })
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
  args: ['--enable-unsafe-swiftshader', '--disable-gpu-shader-disk-cache'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1024, height: 620 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('crash', () => errors.push('Page crashed'))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  const status = async (label) =>
    page.waitForFunction((label) => document.querySelector('#species').textContent === label, label, {
      timeout: 60000,
    })
  const key = page.keyboard
  const samples = habitats.flatMap((h, i) => (h.grazer ? [i] : []))
  assert.ok(samples.length)
  const first = samples[0]
  const map = mapPages(habitats)
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('#continue:visible,#error:visible', { timeout: 120000 })
  assert.equal(await page.isVisible('#error'), false, errors.join(' '))
  await page.click('#continue')
  if (habitats.length > 1) {
    await page.click('[data-zone="' + map.findIndex((p) => p.indices.includes(first)) + '"]')
    await page.click('[data-visit="' + first + '"]')
  }
  await page.waitForSelector('#loading', { state: 'hidden' })
  let current = first
  for (const stop of samples) {
    while (current < stop) {
      await key.press('ArrowRight')
      current++
    }
    const h = habitats[stop]
    async function shot(label) {
      if (frames) await page.screenshot({ path: frames + '/' + h.id + '-' + label + '.jpg', quality: 87 })
    }
    assert.equal(await page.textContent('h1'), h.name)
    await key.press('e')
    await key.press('f')
    await status('Approaching')
    await page.waitForTimeout(780)
    await shot('approach')
    await status('Feeding')
    await page.waitForTimeout(416)
    assert.ok(await page.isVisible('#hud.handoff'))
    await shot('reach')
    await page.waitForTimeout(729)
    await shot('bite')
    await page.waitForSelector('#feed:enabled')
    // At the rail the animal faces the visitor. Turn back into the paddock.
    await key.down('a')
    await page.waitForTimeout(2070)
    await key.up('a')
    await key.press('3')
    assert.equal(await page.textContent('#camera span'), 'Close-up')
    await key.down('w')
    await status(h.id === 'kangaroo' ? 'Hopping' : 'Walking')
    await page.waitForTimeout(705)
    await shot('walk')
    await key.down('Shift')
    await status(h.id === 'kangaroo' ? 'Bounding' : 'Running')
    await page.waitForTimeout(895)
    await shot('run')
    await key.press('j')
    await page.waitForSelector('#leap:disabled', { timeout: 5000 })
    await page.waitForTimeout(310)
    await shot('action')
    await key.up('Shift')
    await key.up('w')
    await status('Resting')
    await page.waitForSelector('#leap:enabled')
    await shot('stop')
    await key.press('e')
    console.log(h.name, 'approach, feeding, walking, running and action completed')
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
