// Run against a local preview or a deployed Pages build via ZOO_URL.
// The full behavioral regression uses the original zoo. Forks exercise the
// same UI with the models, map order, labels and menus in their own config.
import config from '../zoo.config.js'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { isDeepStrictEqual } from 'node:util'
import { fieldRecord } from '../src/fieldGuide.js'
import { hasVoice } from '../src/calls.js'
import { sectionName } from '../src/park.js'
import { fullZoo } from './collection.mjs'
import { aviaryViews } from '../src/aviaryLayout.js'
import { cover, habitats, title } from '../src/simulation.js'

const original = isDeepStrictEqual(habitats, fullZoo.habitats)
const number = (n) => String(n).padStart(2, '0')
const counter = (i) => number(i + 1) + ' / ' + number(habitats.length)
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
  args: ['--enable-unsafe-swiftshader', '--disable-gpu-shader-disk-cache', '--disk-cache-size=1'],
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
    if (r.ok() && /\.glb$/i.test(r.url())) models.add(decodeURIComponent(new URL(r.url()).pathname))
  })
  const assetCount = () =>
    page.evaluate(
      () =>
        performance.getEntriesByType('resource').filter((r) => /\.(glb|bin|webp|gltf)$/i.test(r.name)).length
    )
  const view = page.locator('#camera span')
  const stops = page.locator('#stops button')
  async function assertStop(i) {
    const h = habitats[i]
    assert.equal(await page.locator('h1').textContent(), h.name)
    assert.equal(await page.locator('#zone').textContent(), sectionName(h))
    const place = await page.locator('#place').textContent()
    if (place.startsWith('Nearest stop')) assert.match(place, /^Nearest stop · [0-9]+ m$/)
    else assert.equal(place, h.place)
    assert.equal(await page.locator('#species').textContent(), h.latin)
    assert.equal(
      await page.locator('#play span').textContent(),
      h.aviary ? 'Next viewpoint' : h.snake ? 'Close-up' : 'Play as ' + h.play
    )
    assert.equal(await page.locator('#count').textContent(), counter(i))
    assert.equal(await stops.nth(i).getAttribute('aria-current'), 'true')
    assert.ok(await page.locator('#play').isEnabled())
    assert.ok(await page.locator('#feed').isEnabled())
  }

  await page.goto(url, { waitUntil: 'domcontentloaded' })
  const loading = await page.evaluate(() => ({
    visible: !!document.querySelector('#loading').getClientRects().length,
    locked: document.querySelector('#hud').inert,
    progress: document.querySelector('#progress').position,
  }))
  assert.ok(loading.visible && loading.locked, 'Keep the HUD inactive while the loading screen is up')
  assert.ok(loading.progress > 0 && loading.progress < 1, 'Show loading progress before entry')
  await page.waitForSelector('#continue:visible,#error:visible', { timeout: 120000 })
  assert.equal(await page.locator('#error').isVisible(), false, errors.join('\n'))
  assert.equal(await page.locator('#progress').getAttribute('value'), '100')
  assert.equal(await page.textContent('#continue'), 'Welcome to the Jungle')
  assert.equal(await page.isVisible('#coffee'), !!config.coffee)
  if (config.coffee) {
    assert.equal(
      await page.getAttribute('#coffee', 'href'),
      'https://buymeacoffee.com/' + encodeURIComponent(config.coffee)
    )
    assert.equal(await page.getAttribute('#coffee', 'target'), '_blank')
  }
  await page.click('#continue')
  await page.waitForSelector('#loading', { state: 'hidden', timeout: 60000 })
  assert.equal(await page.locator('#sound').getAttribute('aria-pressed'), 'true')
  assert.equal(await page.locator('#error').isVisible(), false, errors.join('\n'))
  assert.equal(await page.title(), title.replace(/\s+/g, ' ') + ' — Wildlife Explorer')
  if (cover) {
    await page.locator('#portrait').evaluate((img) => img.decode())
    assert.equal(await page.locator('#loading .credit strong').textContent(), cover.species)
    assert.equal(await page.locator('#loading .credit em').textContent(), cover.latin)
  }
  assert.equal(await page.locator('#progress').getAttribute('value'), '100')
  assert.equal(await page.locator('#percent').textContent(), '100%')
  assert.equal(await page.locator('#hud').evaluate((hud) => hud.inert), false)
  const initialRequests = await assetCount()
  const required = new Set()
  for (const h of habitats) {
    if (h.model) required.add(h.model.src)
    else if (h.bear) required.add('animals/bear.glb')
    else if (!h.snake && !h.aviary && (!h.ocean || h.id === 'shark')) required.add('animals/' + h.id + '.glb')
    if (h.live?.includes('Live chicken')) required.add('animals/chicken.glb')
    if (h.live?.includes('Deer')) required.add('animals/deer.glb')
  }
  const expectedModels = new Set(
    [...required].map((path) => decodeURIComponent(new URL(path, page.url()).pathname))
  )
  if (original) assert.equal(models.size, 9, 'All nine animal models should be ready before entry')
  assert.deepEqual(models, expectedModels, 'Load exactly the selected models and prey before entry')
  assert.equal(await stops.count(), habitats.length)
  await assertStop(0)
  await page.click('#map')
  const previews = page.locator('#stops button canvas')
  assert.equal(await previews.count(), habitats.length)
  assert.ok(
    await previews.evaluateAll((images) =>
      images.every((canvas) => {
        const ctx = canvas.getContext('2d')
        const { width, height } = canvas
        if (!ctx || !width || !height) return false
        const pixels = new Uint32Array(ctx.getImageData(0, 0, width, height).data.buffer)
        return pixels.some((pixel) => pixel !== pixels[0])
      })
    ),
    'Each stop should show a rendered preview'
  )
  await page.locator('#parkArt').evaluate((img) => img.decode())
  if (original) {
    const buttons = page.locator('#zones button')
    const zoom = page.locator('#zoomLevel')
    assert.deepEqual(await buttons.allTextContents(), [
      'Whole park',
      'Crocodilians',
      'Big cats',
      'Giants',
      'Aquarium',
      'Bears',
      'Aviaries',
      'Snakes',
    ])
    for (let i = 1; i <= 7; i++) {
      await buttons.nth(i).click()
      await page.waitForTimeout(380)
      assert.ok(parseInt(await zoom.textContent()) > 100)
      assert.equal(await page.locator('#stops button:visible').count(), [0, 4, 2, 2, 4, 3, 2, 4][i])
    }
    await page.keyboard.press('0')
    await page.waitForFunction(() => document.getElementById('zoomLevel').textContent === '100%')
    await page.mouse.move(530, 320)
    await page.mouse.wheel(0, -190)
    await page.waitForFunction(() => parseInt(document.getElementById('zoomLevel').textContent) > 120)
    const sheet = page.locator('#mapSheet')
    const before = await sheet.boundingBox()
    const pin = await stops.nth(4).boundingBox()
    await page.mouse.move(pin.x + 20, pin.y + 20)
    await page.mouse.down()
    await page.mouse.move(pin.x + 85, pin.y + 65, { steps: 6 })
    await page.mouse.up()
    assert.ok((await sheet.boundingBox()).x > before.x + 40, 'drag over a pin must pan, not jump')
    await page.click('#locate')
    await page.waitForTimeout(370)
    assert.equal(await buttons.nth(1).getAttribute('aria-pressed'), 'true')
    await page.keyboard.press('ArrowRight')
    assert.ok(await stops.nth(1).evaluate((b) => b === document.activeElement))
    console.log('Verified map sections, wheel, drag, location and keyboard navigation')
  }
  await page.click('#close')

  await page.click('#hide')
  await page.waitForSelector('body.clean', { state: 'attached' })
  await page.mouse.move(260, 210)
  await page.mouse.down()
  await page.mouse.move(360, 215, { steps: 4 })
  await page.mouse.up()
  assert.ok(await page.locator('body.clean').count(), 'Drag without restoring the interface')
  await page.keyboard.press('Escape')
  await page.waitForSelector('body:not(.clean)', { state: 'attached' })
  await page.keyboard.press('i')
  await page.waitForSelector('body.clean', { state: 'attached' })
  await page.keyboard.press('i')
  await page.waitForSelector('body:not(.clean)', { state: 'attached' })

  if (habitats.length > 1) {
    await page.keyboard.press('ArrowLeft')
    await assertStop(habitats.length - 1)
    await page.keyboard.press('ArrowRight')
    await assertStop(0)
  }
  await page.click('#climate')
  await page.selectOption('#weather', 'Rain')
  await page.selectOption('#lighting', 'Dusk')
  await page.uncheck('#music')
  await page.click('#close')
  await page.waitForFunction(() => document.querySelector('#climate').textContent.includes('Rain'))
  await page.click('#help')
  await page.selectOption('#weather', 'Sun')
  await page.selectOption('#lighting', 'Day')
  await page.check('#music')
  assert.equal(await page.locator('#bindings section').count(), 3)
  await page.click('#close')
  let stop = 0
  const switches = habitats.length > 1 ? [1, 1, -1, ...Array(habitats.length - 1).fill(1)] : []
  for (const change of switches) {
    stop = (stop + change + habitats.length) % habitats.length
    await page.click(change > 0 ? '#next' : '#prev')
    await assertStop(stop)
  }
  assert.equal(await assetCount(), initialRequests, 'navigation requested more assets')
  console.log('Models preloaded and', switches.length, 'rapid switches completed without asset requests')
  assert.equal(await view.textContent(), 'Visitor')
  await page.click('#camera')
  await page.locator('#cameraList button').nth(3).click()
  assert.equal(await view.textContent(), 'Far view')
  await page.keyboard.press('c')
  assert.equal(await view.textContent(), 'Overhead')
  await page.keyboard.press('1')
  await page.click('#sound')
  await page.click('#play')
  assert.equal(await view.textContent(), 'Orbit')
  if (original) {
    assert.equal(await page.textContent('#memberName'), 'Bull crocodile')
    await page.keyboard.press('q')
    assert.equal(await page.textContent('#memberName'), 'Female crocodile')
    await page.keyboard.press('j')
    await page.waitForSelector('#leap:disabled')
    await page.keyboard.press('Shift+q')
    assert.equal(await page.textContent('#memberName'), 'Bull crocodile')
    await page.click('#feed')
    await page.getByRole('button', { name: 'Chicken', exact: true }).click()
    for (const state of ['Chasing', 'Death roll', 'Floating']) {
      await page.waitForFunction((s) => document.querySelector('#species').textContent === s, state, {
        timeout: 40000,
      })
      console.log('Crocodile', state)
    }
  }
  await page.keyboard.press('c')
  assert.equal(await view.textContent(), 'Follow')
  await page.keyboard.press('e')
  await page.click('#sound')

  // The counter distinguishes repeated exhibits even when the names match.
  async function walkBoundary(left) {
    await page.click('#map')
    await stops.nth(left).click()
    for (const [key, index] of [
      ['d', left + 1],
      ['a', left],
    ]) {
      await page.keyboard.down('Shift')
      await page.keyboard.down(key)
      await page.waitForFunction(
        (value) => document.querySelector('#count').textContent === value,
        counter(index)
      )
      await page.keyboard.up(key)
      await page.keyboard.up('Shift')
      await assertStop(index)
    }
  }
  if (habitats.length > 1) await walkBoundary(0)
  for (let i = 1; i < habitats.length - 1; i++) {
    if (habitats[i].ocean && habitats[i + 1].ocean) await walkBoundary(i)
  }
  if (original) console.log('Walked the full four-tank aquarium in both directions')

  await page.setViewportSize({ width: 390, height: 844 })
  if (original) {
    await page.tap('#map')
    const touch = await page.context().newCDPSession(page)
    const pinch = (type, points) =>
      touch.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: points.map((x, id) => ({ x, y: 414, id })),
      })
    await pinch('touchStart', [160, 230])
    await pinch('touchMove', [110, 280])
    await pinch('touchEnd', [])
    await page.waitForFunction(() => parseInt(document.getElementById('zoomLevel').textContent) > 170)
    await touch.detach()
    await page.tap('#zoomLevel')
    await page.waitForFunction(() => document.getElementById('zoomLevel').textContent === '100%')
    await page.tap('#close')
    console.log('Verified phone pinch zoom and reset')
  }
  let toggles = 0
  for (const [i, h] of habitats.entries()) {
    await page.tap('#map')
    await stops.nth(i).tap()
    await page.waitForSelector('#play:enabled')
    await assertStop(i)
    await page.tap('#learn')
    assert.equal(await page.locator('#common').textContent(), h.name)
    assert.equal(await page.locator('#latin').textContent(), h.latin)
    const record = fieldRecord(h)
    for (const note of record.notes) {
      assert.equal(await page.locator('#note').textContent(), note)
      if (record.notes.length > 1) await page.tap('#nextNote')
    }
    assert.equal(await page.isVisible('#listen'), hasVoice(h))
    if (hasVoice(h)) {
      await page.tap('#listen')
      await page.waitForSelector('#listen[aria-pressed=true]', { timeout: 5000 })
    }
    await page.tap('#observe')
    assert.equal(
      await view.textContent(),
      h.aviary ? aviaryViews[record.view].name : { 1: 'Follow', 2: 'Close-up', 4: 'Overhead' }[record.view]
    )
    if (hasVoice(h)) await page.tap('#sound')
    await page.tap('#camera')
    const cameras = page.locator('#cameraList button')
    assert.equal(await cameras.count(), 5)
    await cameras.nth(3).tap()
    assert.equal(await page.isVisible('#roster'), false)
    assert.equal(await page.isVisible('#leap'), false)
    if (h.aviary) {
      assert.equal(await view.textContent(), 'Lookout')
      await page.tap('#play')
      assert.equal(await view.textContent(), 'Skywatch')
      assert.equal(await page.isVisible('#feed'), false)
      await page.keyboard.down('w')
      await page.waitForFunction(() => document.querySelector('#camera span').textContent === 'Visitor')
      await page.keyboard.up('w')
      console.log(h.name, 'viewpoints and free walk passed')
      continue
    }
    assert.equal(await view.textContent(), 'Far view')
    await page.tap('#play')
    assert.equal(await view.textContent(), h.snake ? 'Visitor' : 'Orbit')
    if (original) {
      const count = [2, 2, 2, 2, 2, 3, 4, 5][i] || 1
      assert.equal(await page.isVisible('#roster'), count > 1)
      assert.equal(await page.isVisible('#leap'), !h.snake)
      if (count > 1) {
        const seen = new Set()
        for (let j = 0; j < count; j++) {
          seen.add(await page.textContent('#memberName'))
          await page.tap('#memberNext')
        }
        assert.equal(seen.size, count)
        if (h.id === 'lion') {
          await page.tap('#memberPrev')
          assert.equal(await page.textContent('#memberName'), 'Lioness 2')
          await page.tap('#leap')
          await page.waitForSelector('#leap:disabled')
          await page.waitForSelector('#leap:enabled')
        }
      }
    }
    await page.keyboard.press('3')
    assert.equal(await view.textContent(), 'Close-up')
    await page.keyboard.press('1')
    await page.tap('#feed')
    const options = page.locator('#foods button')
    assert.deepEqual(await options.allTextContents(), [...(h.live || []), ...h.food])
    if (h.live && toggles < 2) {
      const toggle = page.locator('#mealEffects')
      assert.equal(await toggle.isChecked(), toggles === 0)
      await toggle.tap()
      assert.equal(await toggle.isChecked(), toggles !== 0)
      toggles++
    }
    const rect = await page.locator('#foods').boundingBox()
    assert.ok(rect.x >= 0 && rect.x + rect.width <= 390, h.name + ' menu offscreen')
    const goat = original && h.variant === 'mugger'
    const offered = goat ? 'Goat' : (h.live || h.food)[0]
    const exhausts = offered === 'Deer' || goat || (await page.textContent('#ration')).startsWith('1 ')
    await page.locator('#foods').getByRole('button', { name: offered, exact: true }).tap()
    await page.waitForSelector('#feed:disabled', { timeout: 5000 })
    if (original && h.live) {
      await page.waitForFunction(
        () =>
          ['Watching', 'Tracking', 'Stalking', 'Chasing'].includes(
            document.getElementById('species').textContent
          ),
        null,
        { timeout: 15000 }
      )
      await page.waitForFunction(
        () =>
          ['Chasing', 'Striking', 'Pouncing', 'Lunging'].includes(
            document.getElementById('species').textContent
          ),
        null,
        { timeout: 30000 }
      )
    }
    if (original) {
      await page.waitForFunction(() => document.querySelector('#species').textContent === 'Feeding', null, {
        timeout: 45000,
      })
      if (h.live && !h.ocean && !h.snake) {
        await page.waitForFunction(() => document.getElementById('toast').textContent.includes('caught the'))
      }
      if (exhausts) {
        await page.waitForSelector('#digestion:visible', { timeout: 30000 })
        assert.ok(await page.isHidden('#feed'))
        await page.keyboard.press('h')
        await page.keyboard.press('f')
        assert.ok(await page.isHidden('#feed'))
        assert.ok(await page.isVisible('#digestion'))
      } else await page.waitForSelector('#feed:enabled', { timeout: 30000 })
    }
    await page.tap(h.snake ? '#play' : '#leave')
    assert.equal(await view.textContent(), 'Visitor')
    console.log(h.name, 'loaded and playable')
  }
  if (habitats.length > 1) await page.tap('#next')
  const live = habitats.findIndex((h) =>
    original ? h.variant === 'gharial' : h.live && h.live[0] !== 'Deer' && h.live[0] !== 'Goat'
  )
  if (live !== -1) {
    if (live !== 0 || habitats.length === 1) {
      await page.tap('#map')
      await stops.nth(live).tap()
    }
    await page.waitForSelector('#feed:enabled')
    await page.keyboard.press('h')
    assert.equal(await view.textContent(), 'Follow')
    await page.keyboard.down('w')
    await page.waitForFunction(() => document.querySelector('#camera span').textContent === 'Visitor')
    await page.keyboard.up('w')
  }
  assert.deepEqual(models, expectedModels)
  assert.deepEqual(errors, [])
  console.log('Tour passed', url)
} finally {
  await browser.close()
}
