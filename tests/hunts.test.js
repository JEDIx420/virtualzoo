import { digestBetweenTrials } from './collection.mjs'
import { contactDistance } from '../src/hunt.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ground, bounds, step, toss, newAnimal, angle, label } from '../src/simulation.js'
import { standardZoo } from '../src/exhibits.js'
const { habitats } = standardZoo

for (const h of habitats) {
  if (!h.live) {
    test(h.key + ' accepts plant foods only', () => {
      const a = newAnimal(h)
      for (const food of ['Live chicken', 'Deer', 'Goat', 'Live fish', 'Live tuna'])
        assert.equal(toss(a, food), false)
    })
    continue
  }
  for (const food of h.live)
    test(h.key + ' stalks, tracks, and catches ' + food + ' within reach', () => {
      for (const dt of [0.025, 1 / 60, 1 / 90]) {
        const a = newAnimal(h)
        for (let repeat = 0; repeat < 3; repeat++) {
          digestBetweenTrials(a)
          assert.equal(toss(a, food), true)
          assert.equal(toss(a, h.food[0]), false)
          const m = a.meal
          const phases = new Set()
          let grabbed = false,
            travel = 0,
            roll = 0,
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
                const reach = contactDistance(h, a, m)
                assert.ok(range < reach + (h.ocean ? 0.3 : h.wet ? 0.16 : 0.051))
                if (!h.ocean && !h.wet) assert.ok(range >= reach - 0.001)
                assert.ok(Math.abs(angle(Math.atan2(m.z - a.z, m.x - a.x) - a.yaw)) < 0.51)
                if (h.ocean) assert.ok(Math.abs(a.y - m.y) < 0.86)
                grabbed = true
              }
            }
            if (h.id === 'crocodile' && a.meal?.stage === 'eat') {
              phases.add(label(a))
              if (a.roll > 0) {
                assert.ok(a.roll >= roll && a.bite < 0.24)
                assert.equal(label(a), 'Death roll')
                roll = a.roll
              }
            }
          }
          assert.equal(a.meals, repeat + 1)
          assert.ok(grabbed)
          if (!repeat) {
            assert.ok(phases.has(h.ocean ? 'Tracking' : 'Stalking'))
            assert.ok(phases.has('Chasing'))
            assert.ok(phases.has(h.wet ? 'Lunging' : h.ocean ? 'Striking' : 'Pouncing'))
            assert.ok(travel > 2 && change > 0.25)
          }
          if (h.id === 'crocodile') {
            const large = food === 'Goat'
            const order = ['Grabbing', 'Head shake', ...(large ? ['Death roll'] : []), 'Feeding']
            assert.deepEqual([...phases].slice(-order.length), order)
            assert.ok(large ? roll > 0.99 : roll === 0)
            assert.equal(a.roll, 0)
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

test('sharks recover after a missed pass during successive live releases', () => {
  for (const h of habitats.filter((h) => h.ocean)) {
    let retries = 0
    for (const rate of [40, 60, 90]) {
      const a = newAnimal(h)
      for (let i = 0; i < 40; i++) {
        digestBetweenTrials(a)
        toss(a, h.live[0])
        const m = a.meal
        for (let tick = 0; a.meal && tick < rate * 32; tick++) step(a, 1 / rate, true)
        if (m.passUntil) retries++
        assert.equal(a.meal, null, h.key + ' stalled at release ' + i + ' at ' + rate + ' Hz')
        assert.equal(a.meals, i + 1)
      }
    }
    assert.ok(retries > 0, 'the sequence should include at least one recovery')
  }
})
