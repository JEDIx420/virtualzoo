import test from 'node:test'
import assert from 'node:assert/strict'
import { fullZoo } from './collection.mjs'
import { startLife, newAnimal, ground, bounds, angle, pondRadius, step, toss } from '../src/simulation.js'
import { herd } from '../src/grazerRig.js'
import { control, cycleMember } from '../src/player.js'
import { remaining } from '../src/feeding.js'

function family(h, random) {
  const lead = startLife(h, random)
  lead.hunters = herd[h.id].map(([name, scale], index) => {
    const x = index ? 5.4 : -4.4
    const z = h.z - (index ? 4.81 : 7.4)
    return {
      ...newAnimal(h),
      name,
      scale,
      index,
      x,
      z,
      y: ground(h, x, z),
      yaw: index ? 2.26 : 0.66,
      time: random() * 20,
      wait: 2 + random() * 7,
    }
  })
  return lead
}

function finish(lead, target, dt) {
  const { meal } = lead
  assert.ok(meal.hand)
  assert.equal(meal.recipient || lead, target)
  assert.ok(!toss(lead, meal.food))
  let chewing = 0
  const label = lead.h.id + ' ' + (target.name || 'lead')
  for (let frame = 0; lead.meal && frame * dt < 35; frame++) {
    step(lead, dt, true)
    if (meal.stage === 'eat') {
      assert.ok(Math.hypot(target.x - meal.x, target.z - meal.z) < 0.19, label + ' missed the hand')
      assert.ok(Math.abs(angle(target.yaw - meal.yaw)) < 0.17, label + ' turned from the hand')
      if (target.chew > 0.8 && target.offer > 0.95) chewing += dt
      for (const other of [lead, ...lead.hunters]) {
        if (other !== target) assert.ok(!other.chew)
      }
    }
  }
  assert.ok(!lead.meal, label + ' stalled on the approach')
  assert.ok(chewing > 1.5, label + ' did not take the food')
}

for (const h of fullZoo.habitats.filter((h) => h.grazer)) {
  test(h.id + ' completes hand feeds with every member after roaming', () => {
    const served = new Set()
    let seed = 513
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
    for (let i = 0; i < 12; i++) {
      const dt = 1 / [24, 30, 60][i % 3]
      const lead = family(h, random)
      const warmup = Math.floor((random() * 36) / dt)
      for (let k = 0; k < warmup; k++) step(lead, dt)
      for (let j = 0; j < 3; j++) {
        const target = cycleMember(lead, i + j + 1)
        served.add(target.name ?? h.id)
        assert.ok(toss(lead, h.food[0]))
        finish(lead, target, dt)
        assert.equal(remaining(lead), 2 - j)
      }
      assert.ok(!toss(lead, h.food[0]))
      assert.equal(lead.meals, 3)
    }
    assert.equal(served.size, herd[h.id].length + 1)
  })
  test(h.id + ' takes the bank around the spring to accept a hand feed', () => {
    const a = newAnimal(h)
    Object.assign(a, { x: -20, z: -18, yaw: 0.7 })
    assert.ok(toss(a, h.food[0]))
    for (let j = 0; j < 900 && a.meal; j++) {
      step(a, 1 / 30)
      assert.ok(pondRadius(a.x, a.z) > 1)
    }
    assert.equal(a.meals, 1)
  })
  if (herd[h.id].length)
    test(h.id + ' leaves space for the chosen animal when control changes', () => {
      const a = family(h, () => 0.55)
      const b = a.hunters[0]
      assert.ok(toss(a, h.food[0]))
      // Switch to an idle animal standing across the rail after handing out food.
      Object.assign(b, { x: a.meal.x, z: a.meal.z, yaw: 1.27 })
      control(a, b)
      finish(a, a, 1 / 30)
      assert.equal(a.player, b)
      assert.ok(b.z <= bounds(h).front)
    })
}
