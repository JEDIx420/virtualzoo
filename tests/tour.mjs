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
import { viewsFor } from '../src/aviaryLayout.js'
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
    const { pathname } = new URL(r.url())
    if (r.ok() && /\.glb$/i.test(pathname)) models.add(decodeURIComponent(pathname))
  })
  const assetCount = () =>
    page.evaluate(
      () =>
        performance
          .getEntriesByType('resource')
          .filter((r) => /\.(glb|bin|webp|gltf)$/i.test(new URL(r.name).pathname)).length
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
  assert.match(await page.textContent('#continue'), /Get your ticket/)
  assert.equal(await page.isVisible('#chai'), !!config.chai)
  if (config.chai) {
    assert.equal(await page.textContent('#chai'), 'Buy Me a chai')
    assert.equal(
      await page.getAttribute('#chai', 'href'),
      'https://buymeachai.in/' + encodeURIComponent(config.chai)
    )
    assert.equal(await page.getAttribute('#chai', 'target'), '_blank')
  }
  await page.click('#continue')
  if (habitats.length > 1) {
    await page.waitForSelector('#entrance[open]')
    if (original) {
      assert.equal(await page.locator('#entrance [data-zone]').count(), 9)
      await page.click('#entrance [data-zone="5"]')
      assert.equal(await page.locator('#entrance [data-visit]').count(), 3)
      await page.click('#entrance [data-return-map]')
    }
    await page.click('#entrance [data-zone="0"]')
    await page.click('#entrance [data-visit="0"]')
  }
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
  if (original) assert.equal(models.size, 15, 'All fifteen animal models should be ready before entry')
  assert.deepEqual(models, expectedModels, 'Load exactly the selected models and prey before entry')
  assert.equal(await stops.count(), habitats.length)
  await assertStop(0)
  const sections = page.locator('#zones button')
  async function visitStop(i, touch = false) {
    const press = (button) => (touch ? button.tap() : button.click())
    await press(page.locator('#map'))
    // Custom zoos can reorder or repeat habitats. Find the exact numbered stop.
    const target = stops.nth(i)
    const pages = await sections.count()
    for (let n = 1; n < pages && !(await target.isVisible()); n++) {
      await press(page.locator('#mapNext'))
    }
    assert.ok(await target.isVisible(), 'Missing map stop ' + habitats[i].name)
    await press(target)
  }

  const pageNames = [
    'crocodiles',
    'big cats',
    'giants',
    'aquarium',
    'bears',
    'aviaries',
    'snakes',
    'grasslands',
    'world trail',
  ]
  async function checkMapPage(i) {
    await sections.nth(i).and(page.locator('[aria-pressed=true]')).waitFor({ state: 'attached' })
    const expected = habitats.filter(
      (h) => sectionName(h).toLowerCase().replace('crocodilians', 'crocodiles') === pageNames[i]
    )
    const visible = page.locator('#stops button:visible')
    assert.equal(await visible.count(), expected.length, pageNames[i])
    const entries = await visible.evaluateAll(async (buttons) => {
      const map = document.getElementById('mapViewport')
      await Promise.all(
        map
          .getAnimations({ subtree: true })
          .filter((a) => a.effect.getTiming().iterations !== Infinity)
          .map((a) => a.finished)
      )
      const frame = map.getBoundingClientRect()
      // Read the local illustrations independently of the WebGL drawing buffer.
      const sample = document.createElement('canvas')
      sample.width = sample.height = 32
      const ctx = sample.getContext('2d', { willReadFrequently: true })
      return Promise.all(
        buttons.map(async (b) => {
          const img = b.querySelector('img')
          await img.decode()
          const rect = img.getBoundingClientRect()
          const label = b.querySelector('span')
          const text = label.getBoundingClientRect()
          ctx.clearRect(0, 0, 32, 32)
          ctx.drawImage(img, 0, 0, 32, 32)
          const pixels = new Uint32Array(ctx.getImageData(0, 0, 32, 32).data.buffer)
          return {
            label: label.innerText.toLowerCase().replace(/\s+/g, ' '),
            readable:
              text.height > 15 &&
              label.scrollWidth <= label.clientWidth + 1 &&
              text.left >= frame.left - 1 &&
              text.right <= frame.right + 1 &&
              text.top >= frame.top - 1 &&
              text.bottom <= frame.bottom + 1 &&
              document
                .elementFromPoint(text.x + text.width / 2, text.y + text.height / 2)
                ?.closest('button') === b,
            art: pixels.some((pixel) => pixel !== pixels[0]),
            shown:
              rect.width > 40 &&
              rect.height > 30 &&
              rect.left >= frame.left - 1 &&
              rect.right <= frame.right + 1 &&
              rect.top >= frame.top - 1 &&
              rect.bottom <= frame.bottom + 1,
          }
        })
      )
    })
    for (const [j, h] of expected.entries()) {
      assert.ok(
        entries[j].readable && entries[j].label.includes(h.name.toLowerCase()),
        'Missing full label for ' + h.name
      )
      assert.ok(entries[j].art && entries[j].shown, 'Blank or clipped map illustration for ' + h.name)
    }
  }

  await page.click('#map')
  assert.equal(await page.locator('#stops canvas').count(), 0)
  if (original) {
    assert.deepEqual(
      (await sections.allTextContents()).map((text) => text.trim().toLowerCase()),
      pageNames
    )
    for (let i = 0; i < pageNames.length; i++) {
      if (i) await sections.nth(i).click()
      await checkMapPage(i)
    }
    await page.keyboard.press('ArrowRight')
    await checkMapPage(0)
    await page.keyboard.press('ArrowLeft')
    await checkMapPage(pageNames.length - 1)
    await page.click('#locate')
    await checkMapPage(0)
    await assertStop(0)
    console.log('Verified nine illustrated pages, direct selection and keyboard wraparound')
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
  for (let step = 1; step <= habitats.length; step++) {
    await page.click('#next')
    assert.equal(await view.textContent(), 'Overhead', habitats[step % habitats.length].name)
  }
  await page.click('#prev')
  assert.equal(await view.textContent(), 'Overhead')
  await page.keyboard.press('ArrowRight')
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
    for (const state of ['Chasing', 'Head shake', 'Feeding']) {
      await page.waitForFunction((s) => document.querySelector('#species').textContent === s, state, {
        timeout: 40000,
      })
      console.log('Crocodile', state)
    }
    // Keeper throws can now land on a clear patch of bank as well as in the pool.
    await page.waitForFunction(() =>
      ['Floating', 'Basking'].includes(document.querySelector('#species').textContent)
    )
  }
  await page.keyboard.press('c')
  assert.equal(await view.textContent(), 'Follow')
  await page.keyboard.press('e')
  await page.click('#sound')

  // The counter distinguishes repeated exhibits even when the names match.
  async function walkBoundary(left) {
    await visitStop(left)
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
    // Start on the current habitat, then swipe across the map without visiting a stop.
    await checkMapPage(3)
    const touch = await page.context().newCDPSession(page)
    const rect = await page.locator('#mapViewport').boundingBox()
    for (const [type, x] of [
      ['touchStart', 0.75],
      ['touchMove', 0.25],
      ['touchEnd', null],
    ]) {
      await touch.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: x ? [{ x: rect.x + rect.width * x, y: rect.y + rect.height / 2 }] : [],
      })
    }
    await touch.detach()
    await checkMapPage(4)
    await page.tap('#mapPrev')
    await checkMapPage(3)
    for (const i of [4, 5, 6, 7, 8, 0, 1, 2]) {
      await page.tap('#mapNext')
      await checkMapPage(i)
    }
    await page.tap('#close')
    console.log('Verified phone map swiping, paging, artwork and full animal names')
  }
  let toggles = 0
  for (const [i, h] of habitats.entries()) {
    await visitStop(i, true)
    await page.waitForSelector('#play:enabled')
    await assertStop(i)
    await page.tap('#learn')
    assert.equal(await page.locator('#common').textContent(), h.name)
    assert.equal(await page.locator('#latin').textContent(), h.latin)
    const record = fieldRecord(h)
    const art = await page.locator('#specimen').evaluate(async (img) => {
      await img.decode()
      return img.naturalWidth > 0 && img.src
    })
    assert.equal(art, new URL(h.mapArt, page.url()).href)
    assert.equal(await page.isVisible('#reference'), !!record.source)
    for (const [j, note] of record.notes.entries()) {
      assert.equal(await page.locator('#feature').textContent(), record.headings[j])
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
      h.aviary ? viewsFor(h)[record.view].name : { 1: 'Follow', 2: 'Close-up', 4: 'Overhead' }[record.view]
    )
    if (hasVoice(h)) await page.tap('#sound')
    await page.tap('#camera')
    const cameras = page.locator('#cameraList button')
    assert.equal(await cameras.count(), h.aviary ? viewsFor(h).length : 5)
    await cameras.nth(3).tap()
    assert.equal(await page.isVisible('#roster'), false)
    assert.equal(await page.isVisible('#leap'), false)
    if (h.aviary) {
      assert.equal(await view.textContent(), 'Lookout')
      await page.tap('#play')
      assert.equal(await view.textContent(), 'Overhead')
      await page.tap('#play')
      assert.equal(await view.textContent(), viewsFor(h)[5].name)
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
      const count =
        [2, 2, 2, 2, 2, 3, 4, 5][i] || { zebra: 3, giraffe: 2, stag: 2, kangaroo: 3, camel: 2 }[h.id] || 1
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
    if (goat) {
      for (const state of ['Grabbing', 'Head shake', 'Death roll']) {
        await page.waitForFunction((s) => document.querySelector('#species').textContent === s, state, {
          timeout: 45000,
        })
      }
      console.log('Mugger grabbed and shook the goat before rolling')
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
      await visitStop(live, true)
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
