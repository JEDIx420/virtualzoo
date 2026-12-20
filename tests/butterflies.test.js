import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3, PerspectiveCamera } from 'three'
import { fullZoo } from './collection.mjs'
import { createButterflies } from '../src/butterflies.js'
import { blooms } from '../src/butterflyGarden.js'
import { distanceToWalk } from '../src/aviaryLandscape.js'
import { viewsFor } from '../src/aviaryLayout.js'

const garden = fullZoo.habitats.find((h) => h.butterfly)
const tips = blooms.flat(2)
test('flower beds clear the boardwalk and receive the feet of resting butterflies', () => {
  assert.ok(garden.aviary && !garden.food.length)
  assert.ok(tips.length > 300)
  for (const p of tips) assert.ok(distanceToWalk(p.x, p.z) >= 2.25)
  const { root, update } = createButterflies(garden)
  const [bodies, ...wings] = root.children
  assert.equal(wings.length, 3)
  assert.equal(
    wings.reduce((n, m) => n + m.count, 0),
    2 * bodies.count
  )
  const last = Array.from({ length: bodies.count }, () => new Vector3())
  const landed = new Set(),
    flying = new Set()
  let peak = 0
  const p = new Vector3()
  for (let frame = 0; frame <= 720; frame++) {
    update(1 / 30, { time: frame / 30 })
    last.forEach((before, id) => {
      p.fromArray(bodies.instanceMatrix.array, id * 16 + 12)
      assert.ok(p.y > 0.32 && p.y < 12 && Math.abs(p.x) < 22 && p.z < -0.5 && p.z > -42)
      if (frame > 0) {
        const speed = p.distanceTo(before) * 30
        peak = Math.max(peak, speed)
        if (speed > 1) flying.add(id)
        if (speed === 0 && !landed.has(id)) {
          const feet = p.clone()
          feet.y -= 0.026
          assert.ok(tips.some((t) => t.distanceTo(feet) < 0.0001))
          landed.add(id)
        }
      }
      before.copy(p)
    })
  }
  assert.equal(landed.size, bodies.count)
  assert.equal(flying.size, bodies.count)
  assert.ok(peak < 9.5, 'flight speed ' + peak)
})

test('all butterfly viewpoints frame the flight paths, including the macro lens', () => {
  const { root, update } = createButterflies(garden)
  const bodies = root.children[0]
  for (const { eye, target, zoom, name } of viewsFor(garden)) {
    const camera = new PerspectiveCamera(54 * (zoom || 1), 1.6, 0.05, 60)
    camera.position.set(...eye)
    camera.lookAt(...target)
    camera.updateMatrixWorld()
    let seen = 0
    const p = new Vector3()
    for (let t = 0; t < 10; t += 0.5) {
      update(0.5, { time: t })
      for (let i = 0; i < bodies.count; i++) {
        p.fromArray(bodies.instanceMatrix.array, i * 16 + 12).project(camera)
        if (Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) <= 1) seen++
      }
    }
    assert.ok(seen >= 60, name + ' did not frame enough butterflies')
  }
})
