import { test } from 'node:test'
import assert from 'node:assert/strict'
import { habitats, ground, bounds, step, toss, newAnimal, angle, label } from '../src/simulation.js'

for (const h of habitats) {
  if (!h.live) {
    test(h.id + ' accepts plant foods only', () => {
      const a = newAnimal(h)
      for (const food of ['Live chicken', 'Deer', 'Live fish', 'Live tuna'])
        assert.equal(toss(a, food), false)
    })
    continue
  }
  for (const food of h.live)
    test(h.id + ' stalks, tracks, and catches ' + food + ' within reach', () => {
      for (const dt of [0.025, 1 / 60, 1 / 90]) {
        const a = newAnimal(h)
        for (let repeat = 0; repeat < 3; repeat++) {
          assert.equal(toss(a, food), true)
          assert.equal(toss(a, h.food[0]), false)
          const m = a.meal
          const phases = new Set()
          let grabbed = false,
            travel = 0,
            roll = false,
            change = 0
          const start = a.time
          while (a.meal && a.time - start < 32) {
            const before = m.stage,
              x = m.x,
              z = m.z,
              yaw = m.yaw
            step(a, dt, true)
            if (before === 'hunt') {
              travel += Math.hypot(x - m.x, z - m.z)
              change += Math.abs(angle(yaw - m.yaw))
              phases.add(label(a))
              assert.ok(m.speed < 6 && Number.isFinite(m.y))
              if (m.zone === 'pool') assert.ok(ground(h, m.x, m.z) < m.y)
              if (m.zone === 'bank' || m.zone === 'range') assert.equal(ground(h, m.x, m.z), m.y)
              if (m.stage === 'eat') {
                const range = Math.hypot(m.x - a.x, m.z - a.z)
                assert.ok(range < h.reach + 0.35)
                assert.ok(Math.abs(angle(Math.atan2(m.z - a.z, m.x - a.x) - a.yaw)) < 0.51)
                if (h.ocean) assert.ok(Math.abs(a.y - m.y) < 0.86)
                grabbed = true
              }
            }
            if (a.roll > 0) roll = true
          }
          assert.equal(a.meals, repeat + 1)
          assert.ok(grabbed)
          if (!repeat) {
            assert.ok(phases.has(h.ocean ? 'Tracking' : 'Stalking'))
            assert.ok(phases.has('Chasing'))
            assert.ok(phases.has(h.wet ? 'Lunging' : h.ocean ? 'Striking' : 'Pouncing'))
            assert.ok(travel > 2 && change > 0.25)
            assert.equal(roll, m.zone === 'pool')
          }
        }
      }
    })
}
test('steering pauses the automatic hunt and recovers from the far corners', () => {
  for (const h of habitats.filter((h) => h.live))
    for (const food of h.live) {
      for (const side of [-1, 1]) {
        const b = bounds(h)
        const a = Object.assign(newAnimal(h), { x: side * b.width, z: b.back, yaw: side === 1 ? 0 : Math.PI })
        toss(a, food)
        for (let j = 0; j < 30; j++) step(a, 0.025, true, 1, -0.5)
        assert.ok(!a.meal.auto)
        for (let j = 0; j < 1900 && a.meal; j++) step(a, 0.025, true)
        assert.equal(a.meals, 1, h.id + food + side)
      }
    }
})
