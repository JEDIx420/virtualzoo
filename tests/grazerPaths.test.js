import { test } from 'node:test'
import assert from 'node:assert/strict'
import { newAnimal, step, toss, bounds, angle, label } from '../src/simulation.js'
import { fullZoo } from './collection.mjs'

for (const h of fullZoo.habitats.filter((h) => h.grazer)) {
  test(h.name + ' lines up from both sides before reaching the keeper and settles before chewing', () => {
    for (const [x, z, yaw] of [
      [-15, -4, 0],
      [15, -7, Math.PI],
      [1.4, -10, -Math.PI / 2],
    ]) {
      for (const hz of [24, 60]) {
        const a = Object.assign(newAnimal(h), { x, z, yaw })
        assert.ok(toss(a, h.food[0]))
        const m = a.meal
        let rotation = 0,
          reached = false,
          took = false
        for (let i = 0; i < 30 * hz && a.meal; i++) {
          const previous = a.yaw
          step(a, 1 / hz, true)
          if (Math.hypot(a.x - m.x, a.z - m.z) < 0.72) rotation += Math.abs(angle(a.yaw - previous))
          if (a.offer > 0.64) {
            assert.ok(Math.abs(angle(a.yaw - m.yaw)) < 0.25, 'swept outstretched muzzle sideways')
            if (m.stage === 'hunt') reached = true
          }
          if (m.stage === 'eat') {
            assert.ok(a.speed < 0.1, 'stepped through the keeper during a bite')
            took = true
          }
        }
        assert.ok(reached && took && !a.meal)
        assert.ok(rotation < 0.36, 'turned in place at the rail by ' + rotation)
      }
    }
  })
  test(h.name + ' changes direction progressively in a sprint and brakes before the fence', () => {
    const dt = 1 / 60
    for (const curve of [true, false]) {
      const a = Object.assign(newAnimal(h), { x: -18, z: -25, yaw: 0 })
      let fast = 0,
        turning = 0
      for (let i = 0; i < 60 * (curve ? 5 : 17); i++) {
        const { speed, turn } = a
        step(a, dt, true, 1, curve && i >= 192 ? 1 : 0, false, true)
        fast = Math.max(fast, a.speed)
        turning += dt * Math.abs(a.turn)
        assert.ok(Math.abs(a.turn - turn) / dt < 4.5, 'abrupt pivot')
        assert.ok(Math.abs(a.speed - speed) / dt < 5.2, 'abrupt speed change')
        assert.ok(Math.abs(a.turn * a.speed) < 5.4, 'too tight a turn at speed')
      }
      assert.ok(fast > 0.8 * h.sprint, 'never entered the fast gait')
      if (curve) assert.ok(turning > 0.67)
      else {
        assert.ok(Math.abs(bounds(h).width - a.x) < 0.025)
        assert.ok(a.speed < 0.01)
      }
    }
  })
}

for (const h of fullZoo.habitats.filter((h) => ['zebra', 'panda', 'camel'].includes(h.id))) {
  test(h.name + ' uses walking arcs, takes short browsing steps and ramps up from rest', () => {
    const dt = 1 / 40
    const a = Object.assign(newAnimal(h), { x: 8, z: -12, yaw: 0, seed: 1671 })
    step(a, dt, true, 1, 0, false, true)
    const first = a.speed
    for (let k = 0; k < 16; k++) step(a, dt, true, 1, 0, false, true)
    assert.ok(first > 0 && first < a.speed / 30, 'snapped into full acceleration')
    Object.assign(a, {
      speed: 0,
      thrust: 0,
      wait: 0,
      plan: { x: -17, z: -14, pace: h.pace, until: 35, pause: 4 },
    })
    let grazing = 0,
      trot = 0
    for (let k = 0; k < 300 / dt; k++) {
      step(a, dt)
      if (k * dt < 3) {
        assert.ok(Math.abs(a.turn) < 0.52 + 1.2 * a.speed, 'spun through a tight turn')
      }
      if (a.forage > 0.55 && a.speed > 0.22 && a.speed < 0.88) grazing += dt
      if (a.speed > 2.52 && a.speed < 3.42) trot += dt
    }
    assert.ok(grazing > 1.25, 'never browsed while moving')
    if (h.id === 'zebra') assert.ok(trot > 6, 'missed the sustained travelling trot')
  })
}

test('kangaroos walk on a light stick, hop on full forward and bound at speed', () => {
  const h = fullZoo.habitats.find((h) => h.id === 'kangaroo')
  for (const scale of [1, 0.82, 0.63]) {
    const a = Object.assign(newAnimal(h), { x: -18, z: -25, yaw: 0, scale })
    for (const [drive, fast, expected] of [
      [0.37, false, 'Walking'],
      [1, false, 'Hopping'],
      [1, true, 'Bounding'],
    ]) {
      for (let j = 0; j < 85; j++) step(a, 1 / 60, true, drive, 0, false, fast)
      assert.equal(label(a), expected)
    }
  }
})
