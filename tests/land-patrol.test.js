import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildZoo } from '../src/exhibits.js'
import { step, newAnimal } from '../src/simulation.js'

const { habitats } = buildZoo({
  title: 'Land patrol',
  exhibits: ['elephant', 'hippo', 'lion', 'tiger', 'grizzly', 'brownBear', 'blackBear'],
})
for (const h of habitats) {
  test(h.name + ' looks ahead, accelerates gradually and brakes into a pause', () => {
    const heavy = h.id === 'elephant' || h.id === 'hippo'
    for (const dt of [1 / 40, 1 / 90]) {
      const a = newAnimal(h)
      let ready = false,
        stopped = false,
        started = false
      for (let i = 0; i < 80 / dt; i++) {
        const { turn, speed } = a
        step(a, dt)
        if (a.prepare > 0.7 && !started && speed < 0.025) ready = true
        if (a.speed > 0.68 * h.pace) started = true
        if (a.wait > 0.15 && started && a.speed < 0.04) stopped = true
        assert.ok(Math.abs(a.turn - turn) / dt < (heavy ? 1.7 : 3), 'abrupt pivot')
        assert.ok(Math.abs(a.speed - speed) / dt < (heavy ? 1.9 : 2.5), 'abrupt start or stop')
      }
      assert.ok(ready && started && stopped)
      assert.ok(a.waypoint > 5, 'patrol continues through bends')
    }
  })
}
