import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bounds, ground, newAnimal, startLife, step, toss } from '../src/simulation.js'
import { fullZoo } from './collection.mjs'

for (const h of fullZoo.habitats.filter((h) => h.live)) {
  test(h.key + ' can reach live prey across the enclosure', () => {
    for (const food of h.live) {
      const xs = [],
        zs = []
      let approaches = 0
      for (let i = 0; i < 20; i++) {
        const a = startLife(h, () => i / 20)
        a.time = i * 3.17
        a.meals = i % 3
        assert.ok(toss(a, food))
        const m = a.meal
        xs.push(m.x)
        zs.push(m.z)
        const gap = Math.hypot(m.x - a.x, m.z - a.z) - h.reach
        assert.ok(gap > (h.snake ? 1 : 4), food + ' needs room to react')
        if (h.snake) {
          assert.ok(Math.abs(m.x) < 4.3 && m.z >= -9.2 && m.z < -2.4)
        } else {
          const { width, back, front } = bounds(h)
          assert.ok(Math.abs(m.x) < width - 2 && m.z > back + 1 && m.z < front - 0.7)
        }
        let stalk = 0
        for (let tick = 0; tick < 1200 && a.meal; tick++) {
          step(a, 0.025, true)
          if (m.stage !== 'hunt') continue
          if (m.phase === 'Stalking' || m.phase === 'Tracking') stalk++
          if (h.wet) {
            const terrain = ground(h, m.x, m.z)
            assert.ok(food === 'Live fish' ? terrain < m.y : terrain >= 0, food + ' crossed the shoreline')
          }
        }
        if (stalk >= 40) approaches++
        assert.equal(a.meals, (i % 3) + 1, food + ' stalled on trial ' + i)
      }
      assert.ok(Math.max(...xs) - Math.min(...xs) > 5, food + ' needs lateral variation')
      assert.ok(Math.max(...zs) - Math.min(...zs) > (h.snake ? 3 : 9), food + ' needs near and far releases')
      if (!h.snake) assert.ok(approaches >= 10, food + ' should allow time to stalk')
    }
  })
}

test('a companion blocking the release site makes the prey enter elsewhere', () => {
  for (const h of fullZoo.habitats.filter((h) => h.live && !h.ocean && !h.snake)) {
    for (const food of h.live) {
      const solo = newAnimal(h)
      toss(solo, food)
      const a = newAnimal(h)
      const hunter = { x: solo.meal.x, z: solo.meal.z, scale: 0.86 }
      a.hunters = [hunter]
      toss(a, food)
      assert.ok(Math.hypot(a.meal.x - hunter.x, a.meal.z - hunter.z) > h.reach + 3, h.key + food)
    }
  }
})
