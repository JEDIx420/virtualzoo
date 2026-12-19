// node tests/feline-rigs.mjs • sample the loaded GLBs and their skin matrices in Chrome.
// A local in-memory document keeps this independent of scenery, lighting and startup.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const vite = await createServer({
  server: { host: '127.0.0.1', port: 0, hmr: false },
  logLevel: 'error',
})
await vite.listen()
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  await page.route('**/feline-test.html', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><html><head><link rel="icon" href="data:,"></head><body></body></html>',
    })
  )
  await page.goto(vite.resolvedUrls.local[0] + 'feline-test.html')
  for (const id of ['tiger', 'lion']) {
    const results = await page.evaluate(async (id) => {
      const { createCat } = await import('/src/cats.js')
      const {
        standardZoo: { habitats },
      } = await import('/src/exhibits.js')
      const { ground, newAnimal, step, toss } = await import('/src/simulation.js')
      const h = habitats.find((h) => h.id === id)
      const rig = await createCat(id)
      const { root, contacts } = rig
      const mesh = root.getObjectByProperty('isSkinnedMesh', true)
      const vec = () => root.position.clone().set(0, 0, 0)
      const rest = vec()
      // Select a sole vertex close to each paw joint, using actual glTF skinning.
      root.updateMatrixWorld(true)
      const pads = contacts.map((c) => {
        const joint = root.getObjectByName(c.name + '3')
        return { joint, score: Infinity, id: mesh.skeleton.bones.indexOf(joint) }
      })
      const attr = mesh.geometry.attributes
      for (let i = 0; i < attr.position.count; i++) {
        if (attr.skinWeight.getX(i) < 0.999) continue
        const pad = pads.find((p) => p.id === attr.skinIndex.getX(i))
        if (!pad) continue
        mesh.getVertexPosition(i, rest)
        const j = pad.joint.getWorldPosition(vec())
        const score = Math.abs(rest.y) + 0.15 * Math.hypot(j.x - rest.x, j.z - rest.z)
        if (score < pad.score) Object.assign(pad, { score, index: i })
      }
      if (pads.some((p) => p.index === undefined)) throw Error('No sole vertex for ' + id)
      const results = []
      for (const hz of [30, 60, 90]) {
        const dt = 1 / hz,
          a = newAnimal(h)
        const prev = new Map()
        const m = {
          id,
          hz,
          pairs: 0,
          slipMM: 0,
          clearanceMM: 0,
          swing: 0,
          pace: 0,
          meals: 0,
          pickup: [10, 10],
          minY: 10,
        }
        for (let i = 0; i < 32 * hz; i++) {
          const t = i / hz
          if (i === 10 * hz || i === 20 * hz) toss(a, h.food[i === 10 * hz ? 0 : 1])
          const count = Math.ceil(dt / 0.025)
          for (let j = 0; j < count; j++) {
            const drive = t < 6 ? 1 : t < 7 ? -0.6 : t < 10 ? 0.35 : 0
            step(
              a,
              dt / count,
              true,
              drive,
              t < 2 ? 0.4 : t >= 7 && t < 10 ? -0.65 : 0,
              false,
              t > 3 && t < 6
            )
            rig.update(dt / count, a)
          }
          root.position.set(a.x, a.y, a.z)
          root.rotation.y = -a.yaw
          root.updateMatrixWorld(true)
          if (a.eat > 0 && a.eat < 0.21) {
            const jaw = rig.feedPoint.getWorldPosition(vec())
            const food = vec().set(a.meal.x, a.meal.y, a.meal.z)
            m.minY = Math.min(m.minY, jaw.y - ground(h, jaw.x, jaw.z))
            m.pickup[a.meals] = Math.min(m.pickup[a.meals], jaw.distanceTo(food))
          }
          m.pace = Math.max(m.pace, a.speed)
          for (const [k, c] of contacts.entries()) {
            const p = mesh.getVertexPosition(pads[k].index, vec()).applyMatrix4(mesh.matrixWorld)
            const elevation = p.y - ground(h, p.x, p.z)
            if (c.planted) {
              m.clearanceMM = Math.max(m.clearanceMM, Math.abs(elevation) * 1000)
              if (prev.has(k)) {
                m.slipMM = Math.max(m.slipMM, p.distanceTo(prev.get(k)) * 1000)
                m.pairs++
              }
              prev.set(k, p)
            } else {
              m.swing = Math.max(m.swing, elevation)
              prev.delete(k)
            }
          }
          if (!mesh.skeleton.bones.every((b) => b.matrixWorld.elements.every(Number.isFinite)))
            throw Error('Nonfinite bone')
        }
        m.meals = a.meals
        results.push(m)
      }
      return results
    }, id)
    console.table(results)
    for (const m of results) {
      assert.equal(m.meals, 2)
      assert.ok(
        m.pickup.every((d) => d < 0.13),
        'muzzle reaches both meals'
      )
      assert.ok(m.minY > 0, 'lower jaw stays above the terrain')
      assert.ok(m.pairs > 20 * m.hz)
      assert.ok(m.slipMM < 0.05, 'stance drift')
      assert.ok(m.clearanceMM < 12, 'sole height')
      assert.ok(m.swing > 0.1 && m.swing < 0.46, 'swing clearance')
      assert.ok(m.pace > 3.5, 'sprint')
    }
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await vite.close()
}
