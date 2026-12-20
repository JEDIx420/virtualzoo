import { test } from 'node:test'
import assert from 'node:assert/strict'
import { standardZoo } from '../src/exhibits.js'
import { footingPace } from '../src/footing.js'

const animal = (id) => standardZoo.habitats.find((h) => h.id === id)
const dt = 1 / 60

test('cats take shorter, higher steps up the shelf and brace in either direction across its slope', () => {
  const h = animal('lion')
  const flat = { x: 0, z: -3, yaw: 0 }
  const uphill = { x: -5.3, z: -6.2, yaw: 0 }
  const downhill = { ...uphill, yaw: Math.PI }
  const left = { ...uphill, yaw: Math.PI / 2 }
  const right = { ...uphill, yaw: -Math.PI / 2 }
  const normal = footingPace(h, flat, 1, dt)
  const climbing = footingPace(h, uphill, 1, dt)
  const braking = footingPace(h, downhill, 1, dt)
  assert.ok(climbing < braking && braking < normal)
  assert.ok(uphill.footing.cadence > flat.footing.cadence)
  assert.ok(uphill.footing.lift > flat.footing.lift)
  footingPace(h, left, 1, dt)
  footingPace(h, right, 1, dt)
  assert.ok(left.footing.bank * right.footing.bank < 0)
  assert.ok(left.footing.width > flat.footing.width)
})

test('soft ground alters swing gradually and at a consistent rate across frame rates', () => {
  const h = animal('hippo')
  function transition(frames) {
    const a = { x: -4.5, z: -3, yaw: 0 }
    const sand = footingPace(h, a, 1, dt)
    a.x = -8
    const first = footingPace(h, a, 1, 1 / frames)
    for (let i = 1; i < frames; i++) footingPace(h, a, 1, 1 / frames)
    assert.ok(first < sand && first > 1 - a.footing.drag)
    return a.footing.lift
  }
  assert.ok(Math.abs(transition(30) - transition(120)) < 1e-8)
})

test('buoyancy, flight and offshore swimming bypass ground drag', () => {
  const h = animal('crocodile')
  const a = { x: 0, z: -9, yaw: 0, swim: 0 }
  assert.ok(footingPace(h, a, 1, dt) < 1)
  a.swim = 1
  assert.equal(footingPace(h, a, 1, dt), 1)
  a.swim = 0
  a.leap = { lift: 1 }
  assert.equal(footingPace(h, a, 2, dt), 2)
  assert.equal(footingPace(animal('shark'), {}, 2, dt), 2)
})
