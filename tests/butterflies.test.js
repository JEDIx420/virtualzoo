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
          // Remove scaled leg length to locate the pollen disc's crown.
          const scale = new Vector3().fromArray(bodies.instanceMatrix.array, id * 16).length()
          feet.y -= 0.036 + 0.134 * scale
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

test('wings flex on the downstroke and mirrored undersides use a separate pattern', () => {
  const { root, update } = createButterflies(garden)
  for (const m of root.children) {
    for (const attr of Object.values(m.geometry.attributes)) assert.ok(attr.array.every(Number.isFinite))
  }
  const [body, ...wings] = root.children
  const changes = wings.map(() => new Set())
  for (let i = 0; i < 40; i++) {
    update(1 / 60, { time: i / 60 })
    for (const [k, w] of wings.entries()) {
      const { stroke } = w.geometry.attributes
      for (let j = 0; j < w.count; j += 2) {
        assert.equal(stroke.getX(j), 1)
        assert.equal(stroke.getX(j + 1), -1)
        assert.equal(stroke.getY(j), stroke.getY(j + 1))
        changes[k].add(Math.sign(stroke.getY(j)))
      }
    }
  }
  assert.ok(body.geometry.attributes.posture.array.some((x) => x === 1))
  for (const values of changes) assert.ok(values.has(1) && values.has(-1))
  const { width, height, data } = wings[1].material.map.image
  const blue = Math.round(height * 0.29) * width * 4 + Math.round(width * 0.25) * 4
  const brown = blue + 2 * width
  assert.ok(data[blue + 2] > data[blue])
  assert.ok(data[brown] > data[brown + 2])
})

test('no heading flips on short flights and no double-booked flowers over a full minute', () => {
  const { root, update } = createButterflies(garden)
  const bodies = root.children[0],
    prev = Array.from({ length: bodies.count }, () => new Vector3())
  const head = new Vector3()
  for (let frame = 0; frame < 1800; frame++) {
    update(1 / 30, { time: frame / 30 })
    const positions = new Set()
    for (let i = 0; i < bodies.count; i++) {
      const m = bodies.instanceMatrix.array,
        offset = i * 16
      head.fromArray(m, offset + 8)
      if (frame) assert.ok(head.angleTo(prev[i]) < 0.6, 'sudden turn at frame ' + frame)
      prev[i].copy(head)
      if (!bodies.geometry.attributes.posture.getX(i)) {
        const flower = m[offset + 12] + ',' + m[offset + 14]
        assert.ok(!positions.has(flower))
        positions.add(flower)
      }
    }
  }
})

test('a portrait Macro lens keeps the short nectar flights in view', () => {
  const { root, update } = createButterflies(garden)
  const bodies = root.children[0]
  const { eye, target, zoom } = viewsFor(garden).find((v) => v.name === 'Macro')
  const camera = new PerspectiveCamera(85 * zoom, 390 / 844, 0.05, 60)
  camera.position.set(...eye)
  camera.lookAt(...target)
  camera.updateMatrixWorld()
  const p = new Vector3()
  for (let time = 0; time < 60; time += 0.5) {
    update(0.5, { time })
    let seen = 0
    for (let i = 0; i < bodies.count; i++) {
      p.fromArray(bodies.instanceMatrix.array, i * 16 + 12).project(camera)
      if (Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) <= 1) seen++
    }
    assert.ok(seen >= 2, 'empty Macro frame at ' + time)
  }
})
