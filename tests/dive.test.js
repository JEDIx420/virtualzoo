import assert from 'node:assert/strict'
import test from 'node:test'
import { canDive, toggleDive } from '../src/dive.js'
import { standardZoo } from '../src/exhibits.js'
import { triggerLeap } from '../src/leap.js'
import { ground, label, newAnimal, step, toss } from '../src/simulation.js'

function advance(a, seconds, playing = true) {
  let peak = 0
  for (let i = 0; i < seconds * 40; i++) {
    const y = a.y
    step(a, 0.025, playing)
    assert.ok(a.y >= ground(a.h, a.x, a.z))
    peak = Math.max(peak, Math.abs(a.y - y) * 40)
  }
  return peak
}

for (const h of standardZoo.habitats.filter((h) => h.wet)) {
  const animal = () => Object.assign(newAnimal(h), { x: 7, z: -12, yaw: 0, wait: 100 })
  test(h.name + ' can settle below the surface, return early and take a breath automatically', () => {
    const a = animal()
    const scale = h.rigSize || 1
    advance(a, 2)
    const surface = a.y
    assert.ok(toggleDive(a))
    assert.ok(advance(a, 4) < 1, 'abrupt entry')
    assert.ok(a.y < surface - 0.58 * scale)
    assert.equal(label(a), 'Submerged')
    assert.ok(toggleDive(a))
    assert.equal(label(a), 'Surfacing')
    assert.ok(advance(a, 4) < 1, 'abrupt ascent')
    assert.ok(Math.abs(a.y - surface) < 0.14)
    assert.ok(toggleDive(a))
    advance(a, 29)
    assert.ok(!a.diving && a.submersion < 0.01)
    // The same animal is now left alone in the same pool.
    let peak = 0
    for (let i = 0; i < 22; i++) {
      advance(a, 1, false)
      peak = Math.max(peak, a.submersion)
    }
    assert.ok(peak > 0.9, 'no spontaneous dive')
  })

  test(h.name + ' surfaces for a meal or push-off and cannot dive on shore', () => {
    const a = animal()
    assert.ok(toggleDive(a))
    advance(a, 4)
    assert.ok(triggerLeap(a))
    assert.ok(!canDive(a))
    advance(a, 2)
    assert.ok(!a.diving && a.submersion < 0.01)
    Object.assign(a, { x: 7, z: -12 })
    assert.ok(toggleDive(a))
    advance(a, 4)
    assert.ok(toss(a, h.food[0]))
    assert.ok(!toggleDive(a))
    advance(a, 2)
    assert.ok(!a.diving && a.submersion < 0.01)
    advance(a, 27)
    assert.equal(a.meals, 1)
    Object.assign(a, { x: -5, z: -5 })
    assert.ok(!toggleDive(a))
  })
}
