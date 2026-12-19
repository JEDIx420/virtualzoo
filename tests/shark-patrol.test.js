import { digestBetweenTrials } from './collection.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { buildZoo } from '../src/exhibits.js'
import { bounds, newAnimal, startLife, step, toss } from '../src/simulation.js'

const { habitats } = buildZoo({ title: 'Aquarium', exhibits: ['bullShark', 'tigerShark'] })

for (const h of habitats) {
  test(h.name + ' holds a forward arc, varies depth and returns to the window in either direction', () => {
    const b = bounds(h)
    for (const seed of [0.14, 0.54, 0.91]) {
      const a = startLife(h, () => seed)
      let low = Infinity,
        high = -Infinity,
        west = Infinity,
        east = -Infinity,
        near = -Infinity
      const dt = 1 / 40
      for (let i = 0; i < 125 / dt; i++) {
        const { turn, y } = a
        const manual = i * dt >= 20 && i * dt < 40
        step(a, dt, manual, manual ? 1 : 0, 0, false, manual)
        assert.ok(a.speed > 1, 'shark stopped')
        assert.ok(Math.abs(a.turn - turn) < 1.45 * dt, 'abrupt bank')
        assert.ok(Math.abs(a.turn) / a.speed < 0.35, 'swung around without moving forward')
        assert.ok(Math.abs(a.y - y) < 0.7 * dt && Math.abs(a.pitch) <= 0.31)
        assert.ok(Math.abs(a.x) < b.width && a.z < b.front && a.z > b.back)
        if (i * dt < 60) continue
        if (Math.abs(a.x) < 5) near = Math.max(near, a.z)
        low = Math.min(low, a.y)
        high = Math.max(high, a.y)
        west = Math.min(west, a.x)
        east = Math.max(east, a.x)
      }
      assert.ok(east - west > 27 && near > -8, 'failed to resume the circuit')
      assert.ok(high - low > 1.5)
      assert.ok(h.id === 'bullShark' ? low > -1.5 : low < -2.5, 'lost the species-specific search depth')
    }
  })

  test(h.name + ' intercepts tuna at jaw height and takes repeated prepared feeds', () => {
    for (const rate of [24, 40, 60, 90]) {
      const a = startLife(h, () => rate / 100)
      for (let i = 0; i < rate * 15; i++) step(a, 1 / rate)
      const foods = [h.live[0], h.live[0], ...h.food, h.live[0]]
      for (const food of foods) {
        digestBetweenTrials(a)
        assert.ok(toss(a, food))
        let bit = false
        for (let i = 0; i < rate * 32 && a.meal; i++) {
          step(a, 1 / rate)
          assert.ok(a.speed > 1 && Math.abs(a.turn) / a.speed < 0.62)
          if (bit || a.meal?.stage !== 'eat') continue
          const dx = a.meal.x - a.x,
            dz = a.meal.z - a.z
          assert.ok(
            Math.abs(dx * Math.cos(a.yaw) + dz * Math.sin(a.yaw) - h.reach) < 0.45,
            'missed the mouth longitudinally'
          )
          assert.ok(Math.abs(dz * Math.cos(a.yaw) - dx * Math.sin(a.yaw)) < 0.5, 'missed to the side')
          assert.ok(Math.abs(a.y - a.meal.y - 0.19) < 0.42, 'bite at the wrong depth')
          bit = true
        }
        assert.ok(bit && !a.meal, food)
      }
      assert.equal(a.meals, foods.length)
    }
  })
  test(h.name + ' clears corners and lines up a new pass after surfacing too late', () => {
    const { width, back, front } = bounds(h)
    for (const [x, z, yaw] of [
      [-width, front, 2.4],
      [width, back, -0.8],
      [2.366, -16.079, 2.754],
    ]) {
      const a = Object.assign(newAnimal(h), { x, z, yaw, speed: 1.32, time: 4.73, y: -4.269, depth: -4.269 })
      assert.ok(toss(a, h.food[0]))
      for (let i = 0; i < 40 * 30 && a.meal; i++) step(a, 1 / 40)
      assert.equal(a.meals, 1)
    }
  })
}

const collection = buildZoo({ title: 'Sharks', exhibits: ['shark', 'hammerhead', 'bullShark', 'tigerShark'] })
for (const h of collection.habitats) {
  test(h.name + ' changes search direction, depth and crossing points throughout ten minutes', () => {
    const a = startLife(h, () => 0.14)
    const b = bounds(h)
    const passes = new Set()
    let right = 0,
      left = 0,
      level = 0,
      low = Infinity,
      high = -Infinity
    const dt = 1 / 40
    for (let i = 0; i < 600 / dt; i++) {
      const { x, y, turn } = a
      step(a, dt)
      assert.ok(a.speed > 1 && Math.abs(a.turn - turn) < 1.45 * dt)
      assert.ok(Math.abs(a.x) < b.width && a.z < b.front && a.z > b.back)
      if (h.id === 'tigerShark' && a.y < -2.6) assert.ok(Math.abs(a.x) < 17, 'dived into the shelf')
      high = Math.max(high, a.y)
      low = Math.min(low, a.y)
      if (Math.abs(y - a.y) < 0.08 * dt) level++
      if (a.x * x > 0) continue
      passes.add([Math.round(a.z), Math.round(2 * a.y)].join())
      if (a.z > -10) {
        if (a.x < 0) left++
        else right++
      }
    }
    assert.ok(passes.size >= 12, 'kept retracing the same path')
    assert.ok(left > 0 && right > 0, 'never reversed direction by the window')
    assert.ok(high - low > 2 && level * dt > 12, 'expected both descents and level swims')
  })
}
