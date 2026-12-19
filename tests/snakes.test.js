import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Vector3 } from 'three'
import { buildZoo } from '../src/exhibits.js'
import { label, newAnimal, step, toss } from '../src/simulation.js'
import { createSnake } from '../src/snakes.js'

const { habitats } = buildZoo({
  title: 'Reptiles',
  exhibits: ['anaconda', 'reticulated', 'rockpython', 'cobra'],
})

// Opposite vertices of a ring give the center of the actual deformed skin.
function measure(mesh) {
  const { position: p, normal, uv } = mesh.geometry.attributes
  const a = new Vector3(),
    b = new Vector3(),
    last = new Vector3()
  let length = 0,
    lowest = Infinity
  let stride = 1
  while (uv.getY(stride) === 0) stride++
  for (let i = 0; i < p.count; i += stride) {
    a.fromBufferAttribute(p, i).lerp(b.fromBufferAttribute(p, i + (stride - 1) / 2), 0.5)
    if (i) length += a.distanceTo(last)
    last.copy(a)
    lowest = Math.min(lowest, p.getY(i))
    assert.ok(Math.abs(b.fromBufferAttribute(normal, i).length() - 1) < 0.001)
  }
  assert.ok(lowest >= -0.011, 'skin should stay above the soil')
  return length
}

for (const h of habitats) {
  const cobra = h.id === 'cobra'
  test(h.name + ' locates live prey, strikes, grips and feeds in one continuous pose', () => {
    const a = newAnimal(h)
    const rig = createSnake(h)
    const byName = (name) => rig.root.getObjectByName(name)
    const body = byName('Spine')
    const prey = byName(cobra ? 'Rat snake prey' : 'Rabbit')
    const lower = byName('Lower jaw')
    rig.update(0, a)
    const length = measure(body)
    assert.ok(length > 6)
    assert.equal(prey.visible, false)
    assert.equal(toss(a, h.live[0]), true)
    assert.equal(toss(a, h.food[0]), false)
    const initialX = a.meal.x
    const phases = new Set()
    let peak = 0,
      coil = 0,
      pulse = 0
    const dt = 1 / 60
    for (let frame = 0; frame < 16 / dt && a.meal; frame++) {
      step(a, dt)
      phases.add(label(a))
      if (a.meal?.stage === 'eat') {
        const m = a.meal
        assert.ok(initialX - m.x > 2)
        // Check attachment in the animal's jaw frame while it retracts.
        const dx = m.x - a.x,
          dz = m.z - a.z
        const d = Math.hypot(dx, dz)
        assert.ok(d > 0.22 && d < 0.34)
        assert.ok(Math.abs(dx * Math.sin(a.yaw) - dz * Math.cos(a.yaw)) < 0.001)
      }
      coil = Math.max(coil, a.feeding.coil)
      pulse = Math.max(pulse, a.feeding.gulp)
      if (frame % 11 === 0 || Math.abs(a.time - 3.66) < 0.012 || !a.meal) {
        rig.update(dt, a)
        peak = Math.max(peak, -lower.rotation.z)
        rig.root.updateMatrixWorld()
        assert.ok(new Box3().setFromObject(lower.children[0], true).min.y > -0.005, 'jaw above ground')
        assert.ok(Math.abs(measure(body) - length) < 0.14, 'the lunge must use the existing body length')
        if (a.meal && a.feeding.swallowed < 0.96) {
          assert.ok(prey.visible)
          assert.ok(Math.abs(prey.position.x - a.meal.x) < 0.001)
        }
      }
    }
    for (const phase of [
      'Tracking',
      'Stalking',
      'Striking',
      cobra ? 'Envenomating' : 'Constricting',
      'Feeding',
      'Swallowing',
    ]) {
      assert.ok(phases.has(phase), phase)
    }
    assert.ok(peak > 0.49)
    assert.equal(coil, cobra ? 0 : 1)
    assert.equal(pulse, 1)
    assert.equal(a.meals, 1)
    assert.equal(a.meal, null)
    assert.equal(prey.visible, false)
    assert.equal(a.bite, 0)
    assert.equal(Math.abs(lower.rotation.z), 0)
  })
  test(h.name + ' accepts only its diet, with stable prepared prey and repeat meals', () => {
    const a = newAnimal(h)
    assert.equal(toss(a, 'Hay'), false)
    let n = 0
    for (const food of [...h.food, ...h.live]) {
      assert.ok(toss(a, food))
      const live = h.live.includes(food)
      assert.equal(a.meal.live, live)
      const x = a.meal.x
      let coil = 0
      for (let i = 0; i < 450 && a.meal; i++) {
        step(a, 1 / 27)
        if (!live && a.meal?.stage === 'hunt') assert.equal(a.meal.x, x)
        coil = Math.max(coil, a.feeding.coil)
      }
      assert.equal(coil, live && !cobra ? 1 : 0)
      assert.equal(a.meals, ++n)
      assert.equal(a.meal, null)
    }
  })
}
